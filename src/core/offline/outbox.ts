import axios from "axios";
import { openDB, type IDBPDatabase } from "idb";
import { apiClient } from "../../api/client";

/** Tên IndexedDB database lưu outbox */
const DB_NAME = "signage-outbox";
/** Tên object store (bảng) chứa các request pending */
const STORE_NAME = "requests";
/** Tên index để tra cứu theo dedupeKey */
const DEDUPE_INDEX = "by-dedupe-key";

/** Số lần retry tối đa cho một request trong outbox trước khi bị xóa */
const MAX_ATTEMPTS = 25;
/** Số entry tối đa trong outbox; entry cũ nhất sẽ bị xóa nếu vượt quá */
const MAX_ENTRIES = 5000;

import type { OutboxEntry, PostOptions } from "../../dto";
export type { PostOptions };

/** Promise singleton đến IndexedDB instance (lazy init) */
let dbPromise: Promise<IDBPDatabase> | null = null;

/**
 * Lấy (hoặc khởi tạo) kết nối IndexedDB cho outbox.
 *
 * Sử dụng lazy init — chỉ tạo DB một lần, các lần gọi sau dùng lại promise.
 * Schema: object store `requests` với `id` autoIncrement và index `by-dedupe-key`.
 *
 * @returns Promise resolve với IDBPDatabase instance
 */
function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex(DEDUPE_INDEX, "dedupeKey");
      },
    });
  }
  return dbPromise;
}

/**
 * Kiểm tra lỗi có nên được retry không.
 *
 * Các lỗi được retry:
 * - Không có response (mất mạng, timeout)
 * - HTTP 408 (Request Timeout)
 * - HTTP 429 (Too Many Requests — server quá tải)
 * - HTTP 5xx (lỗi server)
 *
 * Không retry các lỗi client (4xx) vì gửi lại cũng sẽ thất bại.
 *
 * @param error - Lỗi bắt được
 * @returns `true` nếu nên đưa vào outbox để retry sau
 */
function isRetryable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;

  const status = error.response?.status;
  if (status == null) return true;
  if (status === 408 || status === 429) return true;
  return status >= 500;
}

/**
 * Thêm một request vào outbox IndexedDB để gửi lại sau.
 *
 * Xử lý deduplication: Nếu đã có entry với cùng `dedupeKey`, xóa entry cũ
 * trước khi thêm entry mới (đảm bảo chỉ có 1 bản pending cho mỗi key,
 * VD: chỉ giữ heartbeat mới nhất, ACK mới nhất cho mỗi command).
 *
 * Giới hạn kích thước outbox: Nếu vượt `MAX_ENTRIES`, xóa các entry cũ nhất.
 *
 * @param entry - Request cần đưa vào hàng đợi (không có trường `attempts`)
 */
async function enqueue(entry: Omit<OutboxEntry, "attempts">): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);

  if (entry.dedupeKey) {
    const stale = await store.index(DEDUPE_INDEX).getAllKeys(entry.dedupeKey);
    for (const key of stale) await store.delete(key);
  }

  await store.add({ ...entry, attempts: 0 } satisfies OutboxEntry);

  const total = await store.count();
  if (total > MAX_ENTRIES) {
    let toDrop = total - MAX_ENTRIES;
    let cursor = await store.openCursor();
    while (cursor && toDrop > 0) {
      await cursor.delete();
      toDrop -= 1;
      cursor = await cursor.continue();
    }
  }

  await tx.done;
}

/**
 * Gửi POST request có khả năng chịu lỗi (reliable post).
 *
 * Thử gửi ngay qua API. Nếu thất bại:
 * - Lỗi có thể retry (mạng, timeout, 5xx): đưa vào outbox IndexedDB để gửi lại sau
 * - Lỗi không retry (4xx): bỏ qua và log cảnh báo
 *
 * `queueWhenOffline = false` cho phép tắt tính năng queue trong trường hợp
 * không cần đảm bảo delivery (VD: analytics không quan trọng).
 *
 * @param url - Đường dẫn API (relative, sẽ được apiClient xử lý base URL)
 * @param body - Request body (sẽ được JSON serialize)
 * @param options - Tùy chọn: queue, dedupeKey, maxAgeMs
 * @returns `true` nếu gửi thành công ngay, `false` nếu đã đưa vào queue hoặc bị drop
 */
export async function postReliable(
  url: string,
  body: unknown,
  options: PostOptions = {},
): Promise<boolean> {
  const { queueWhenOffline = true, dedupeKey, maxAgeMs } = options;

  try {
    await apiClient.post(url, body);
    return true;
  } catch (error) {
    if (queueWhenOffline && isRetryable(error)) {
      await enqueue({ url, body, createdAt: Date.now(), dedupeKey, maxAgeMs });
    } else if (!isRetryable(error)) {
      console.warn(`[outbox] Bỏ qua request hỏng tới ${url}:`, error);
    }
    return false;
  }
}

/** Flag ngăn chạy nhiều flush đồng thời */
let flushing = false;

/**
 * Xả (flush) toàn bộ hàng đợi outbox — gửi lại tất cả request pending lên server.
 *
 * Logic flush:
 * 1. Chỉ chạy khi có mạng (`navigator.onLine`) và không đang flush
 * 2. Với mỗi entry:
 *    - Nếu đã hết hạn (`maxAgeMs`) hoặc vượt quá số lần retry → xóa
 *    - Thử gửi lại; nếu thành công → xóa; nếu lỗi không retry → xóa
 *    - Nếu lỗi có thể retry → tăng `attempts` và **dừng lại** (không tiếp tục flush)
 *      để tránh tạo áp lực lên server khi đang có lỗi
 *
 * @returns Promise resolve khi flush hoàn tất (hoặc dừng sớm do lỗi retry)
 */
export async function flushOutbox(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  flushing = true;

  try {
    const db = await getDb();
    const entries = (await db.getAll(STORE_NAME)) as Required<
      Pick<OutboxEntry, "id">
    >[] &
      OutboxEntry[];

    for (const entry of entries) {
      const expired =
        entry.maxAgeMs != null && Date.now() - entry.createdAt > entry.maxAgeMs;

      if (expired || entry.attempts >= MAX_ATTEMPTS) {
        await db.delete(STORE_NAME, entry.id!);
        continue;
      }

      try {
        await apiClient.post(entry.url, entry.body);
        await db.delete(STORE_NAME, entry.id!);
      } catch (error) {
        if (!isRetryable(error)) {
          await db.delete(STORE_NAME, entry.id!);
          continue;
        }

        await db.put(STORE_NAME, { ...entry, attempts: entry.attempts + 1 });
        break;
      }
    }
  } catch (error) {
    console.warn("[outbox] Không xả được hàng đợi:", error);
  } finally {
    flushing = false;
  }
}

/**
 * Đếm số request đang chờ trong outbox.
 * Dùng để hiển thị badge/indicator trên UI cảnh báo có data chưa đồng bộ.
 *
 * @returns Số entry pending trong outbox, hoặc 0 nếu lỗi DB
 */
export async function countPendingOutbox(): Promise<number> {
  try {
    return await (await getDb()).count(STORE_NAME);
  } catch {
    return 0;
  }
}

/**
 * Khởi động vòng lặp tự động flush outbox.
 *
 * Flush được kích hoạt bởi hai cơ chế:
 * - **Event `online`**: Ngay khi thiết bị có mạng trở lại → flush ngay
 * - **Interval định kỳ**: Mặc định 60 giây → đảm bảo retry kể cả khi không mất mạng hẳn
 *
 * @param intervalMs - Khoảng thời gian giữa các lần flush định kỳ (ms), mặc định 60s
 * @returns Hàm cleanup để dừng vòng lặp và gỡ event listener
 */
export function startOutboxFlushLoop(intervalMs = 60_000): () => void {
  const onOnline = () => void flushOutbox();

  window.addEventListener("online", onOnline);
  void flushOutbox();
  const timer = setInterval(() => void flushOutbox(), intervalMs);

  return () => {
    window.removeEventListener("online", onOnline);
    clearInterval(timer);
  };
}
