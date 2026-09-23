import { API_ENDPOINTS } from "../../services";
import type { MediaRef } from "../../platform";
import { getPlatform } from "../../platform";
import type { Media } from "../../types/domain";
import { EFileType, ESyncStatus } from "../../types/enums";
import { postReliable } from "../offline/outbox";

import type { SyncFailReason, SyncOptions } from "../../dto";
export type { SyncFailReason, SyncOptions };

/**
 * Số lượng download media chạy song song tối đa.
 * Giới hạn để tránh OOM và tránh bị server/CDN rate-limit.
 */
const MAX_CONCURRENT_DOWNLOADS = 2;

/** Task download được queue để kiểm soát concurrency */
type QueuedTask = {
  /** Số ưu tiên thấp hơn = được xử lý trước (như priority queue) */
  priority: number;
  run: () => Promise<void>;
};

/** Hàng đợi download đang chờ thực thi */
const downloadQueue: QueuedTask[] = [];
/** Số download đang chạy đồng thời hiện tại */
let downloadRunning = 0;

/**
 * Chạy các task download tiếp theo từ queue cho đến khi đạt giới hạn concurrency.
 *
 * Sắp xếp queue theo priority trước mỗi lần pump để đảm bảo
 * media quan trọng hơn (đang hiển thị) được download trước.
 * Mỗi task khi hoàn thành sẽ gọi lại `pumpDownloads` để chạy task tiếp.
 */
function pumpDownloads() {
  while (downloadRunning < MAX_CONCURRENT_DOWNLOADS && downloadQueue.length) {
    downloadQueue.sort((a, b) => a.priority - b.priority);
    const task = downloadQueue.shift();
    if (!task) break;
    downloadRunning += 1;
    void task.run().finally(() => {
      downloadRunning -= 1;
      pumpDownloads();
    });
  }
}

/**
 * Thêm một tác vụ download vào hàng đợi có kiểm soát concurrency.
 *
 * @param priority - Ưu tiên download: số thấp hơn = được thực hiện trước
 *   - 0-2: Media đang hiển thị trực tiếp (critical)
 *   - 4: Prefetch playlist hiện tại
 *   - 5: Sync thông thường
 *   - 6+: Background prefetch
 * @param fn - Hàm async thực hiện download, trả về local URL của media
 * @returns Promise resolve với kết quả của `fn` khi download hoàn thành
 */
function scheduleDownload<T>(
  priority: number,
  fn: () => Promise<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    downloadQueue.push({
      priority,
      run: async () => {
        try {
          resolve(await fn());
        } catch (err) {
          reject(err);
        }
      },
    });
    pumpDownloads();
  });
}

/**
 * Thực thi một hàm async với cơ chế retry tự động, sử dụng exponential backoff.
 *
 * Thời gian chờ giữa các lần retry: 400ms, 800ms, 1600ms... (400 × 2^i)
 * Dùng cho các thao tác có thể thất bại tạm thời như download file lớn.
 *
 * @param fn - Hàm cần retry
 * @param attempts - Số lần thử tối đa (mặc định 3)
 * @returns Kết quả thành công đầu tiên
 * @throws Lỗi từ lần thử cuối cùng nếu tất cả đều thất bại
 */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** i));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/**
 * Báo cáo trạng thái đồng bộ của một media item lên server.
 *
 * Dùng `postReliable` với dedupeKey để đảm bảo chỉ có một báo cáo pending
 * cho mỗi media item trong outbox (trạng thái mới ghi đè cũ).
 *
 * @param mediaId - ID của media cần báo cáo
 * @param status - Trạng thái: DOWNLOADING, SYNCED, hoặc FAILED
 * @param extra - Thông tin bổ sung: lý do thất bại hoặc checksum local
 */
function reportSyncStatus(
  mediaId: string,
  status: ESyncStatus,
  extra: {
    failedReason?: string;
    localChecksum?: string;
  } = {},
): Promise<boolean> {
  return postReliable(
    API_ENDPOINTS.DEVICE.CONTENT_SYNC_REPORT,
    { mediaId, status, ...extra },
    { dedupeKey: `content-sync:${mediaId}` },
  );
}

/**
 * Chuyển đổi từ domain `Media` sang `MediaRef` của platform layer.
 * Platform chỉ cần id, url và checksum để quản lý cache.
 *
 * @param media - Media object từ domain/API
 * @returns MediaRef tối giản cho platform
 */
function toMediaRef(media: Media): MediaRef {
  return {
    id: media.id,
    url: media.fileUrl,
    checksum: media.checksum || "",
  };
}

/** Map các download đang chạy (mediaId → Promise<localUrl>) để tránh duplicate */
const inFlight = new Map<string, Promise<string>>();

/**
 * Kiểm tra kết nối internet hiện tại.
 * Fallback `true` nếu chạy trong môi trường không có `navigator` (Node.js, tests).
 */
export function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine !== false;
}

/**
 * Kiểm tra URL có phải là HLS stream (`.m3u8`) không.
 * HLS stream không cần download về local — phát trực tiếp từ URL.
 *
 * @param urlString - URL cần kiểm tra
 */
export function isHlsMediaUrl(urlString: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(urlString || "");
}

/**
 * Kiểm tra media có phải là stream (HLS hoặc loại STREAM) không.
 * Stream media được phát trực tiếp, không download cache.
 *
 * @param media - Media object cần kiểm tra
 */
export function isStreamLike(media: Media): boolean {
  return media.fileType === EFileType.STREAM || isHlsMediaUrl(media.fileUrl);
}

/**
 * Kiểm tra URL có phải là địa chỉ nội bộ dev không (emulator, localhost).
 * URL nội bộ không hợp lệ để dùng trong production — chỉ trong môi trường dev.
 *
 * @param urlString - URL cần kiểm tra
 */
export function isDevInternalUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "10.0.2.2" ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

/**
 * Kiểm tra URL có phải là media đã được cache bởi Android platform không.
 *
 * Hai dạng URL cache trên Android:
 * - `content://...mediacache/...` (Content Provider URI)
 * - `https://appassets.androidplatform.net/cms-media/...` (Asset serving)
 *
 * @param urlString - URL cần kiểm tra
 */
export function isAndroidCachedMediaUrl(urlString: string): boolean {
  if (!urlString) return false;
  if (
    urlString.startsWith("content://") &&
    urlString.includes(".mediacache/")
  ) {
    return true;
  }
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "appassets.androidplatform.net" &&
      url.pathname.startsWith("/cms-media/")
    );
  } catch {
    return (
      urlString.startsWith(
        "https://appassets.androidplatform.net/cms-media/",
      ) || urlString.startsWith("appassets://")
    );
  }
}

/**
 * Kiểm tra URL có phải là media đã được cache bởi Electron platform không.
 *
 * Dạng URL cache trên Electron:
 * - `cms-media://...` (custom protocol)
 * - `appassets://...` (shared protocol)
 *
 * @param urlString - URL cần kiểm tra
 */
export function isElectronCachedMediaUrl(urlString: string): boolean {
  return (
    !!urlString &&
    (urlString.startsWith("cms-media://") ||
      urlString.startsWith("appassets://"))
  );
}

/**
 * Kiểm tra URL có phải là media đã được cache local không (bất kỳ platform).
 * Bao gồm: Android cache, Electron cache, và Blob URL (web).
 *
 * @param urlString - URL cần kiểm tra
 */
export function isLocalCachedMediaUrl(urlString: string): boolean {
  return (
    isAndroidCachedMediaUrl(urlString) ||
    isElectronCachedMediaUrl(urlString) ||
    urlString.startsWith("blob:")
  );
}

/**
 * Kiểm tra URL có phải là URL media local có thể phát được trên thiết bị không.
 * Alias của `isLocalCachedMediaUrl` — giữ tên rõ nghĩa hơn cho caller.
 *
 * @param urlString - URL cần kiểm tra
 */
export function isDeviceLocalPlayableUrl(urlString: string): boolean {
  return isLocalCachedMediaUrl(urlString);
}

/**
 * Kiểm tra URL có phải là URL remote hợp lệ để download không.
 *
 * URL hợp lệ cần:
 * - Là HTTP hoặc HTTPS
 * - Không phải địa chỉ dev nội bộ
 * - Không phải Android asset server
 *
 * @param urlString - URL cần kiểm tra
 */
export function isValidRemoteMediaUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (isDevInternalUrl(urlString)) return false;
    if (url.hostname === "appassets.androidplatform.net") return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Kiểm tra URL media có hợp lệ để dùng không (alias của `isValidRemoteMediaUrl`).
 *
 * @param urlString - URL cần kiểm tra
 */
export function isValidMediaUrl(urlString: string): boolean {
  return isValidRemoteMediaUrl(urlString);
}

/**
 * Lấy URL tốt nhất để phát media.
 * Hiện tại trả về `fileUrl` trực tiếp, có thể mở rộng để chọn mirror/CDN sau.
 *
 * @param media - Media object
 * @returns URL để phát hoặc chuỗi rỗng nếu không có
 */
export function getBestMediaUrl(media: Media): string {
  return media.fileUrl || "";
}

/**
 * Đồng bộ một media item về thiết bị: kiểm tra cache → download nếu cần.
 *
 * Luồng xử lý:
 * 1. **Stream**: Trả về fileUrl ngay (không download HLS/STREAM)
 * 2. **Cache hit**: Kiểm tra platform cache, trả về nếu checksum khớp và URL hợp lệ
 * 3. **Offline + no cache**: Báo FAILED (SKIPPED_OFFLINE), ném lỗi
 * 4. **URL không hợp lệ**: Báo FAILED (INVALID_URL), ném lỗi
 * 5. **Download**: Báo DOWNLOADING → tải về qua `scheduleDownload` + `withRetry`
 *    - Nếu download OK: Báo SYNCED, trả về local URL
 *    - Nếu download fail nhưng có mạng: Dùng remote URL tạm, schedule background retry
 *    - Nếu download fail và offline: Ném lỗi
 *
 * @param media - Media cần sync
 * @param priority - Ưu tiên download (thấp hơn = ưu tiên hơn)
 * @returns Local URL của media (hoặc remote URL nếu chưa cache được)
 */
async function syncMedia(media: Media, priority: number): Promise<string> {
  const platform = getPlatform();
  const ref = toMediaRef(media);

  if (isStreamLike(media) && isValidRemoteMediaUrl(media.fileUrl)) {
    return media.fileUrl;
  }

  const cached = await platform.lookupMedia(ref);
  if (cached?.url && (cached.checksumMatches || !ref.checksum)) {
    if (isDevInternalUrl(cached.url)) {
      console.warn(
        `[mediaSync] Cache trả về URL dev nội bộ: ${cached.url}, bỏ qua entry`,
      );
    } else if (
      isLocalCachedMediaUrl(cached.url) ||
      isValidRemoteMediaUrl(cached.url)
    ) {
      return cached.url;
    }
  }

  if (!isOnline()) {
    if (cached?.url && isLocalCachedMediaUrl(cached.url)) {
      return cached.url;
    }
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: "SKIPPED_OFFLINE",
    });
    throw new Error(`SKIPPED_OFFLINE: không có bản local cho ${media.id}`);
  }

  if (!isValidRemoteMediaUrl(media.fileUrl)) {
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: `INVALID_URL: ${media.fileUrl}`,
    });
    throw new Error(`INVALID_URL: ${media.fileUrl}`);
  }

  await reportSyncStatus(media.id, ESyncStatus.DOWNLOADING);

  try {
    const url = await scheduleDownload(priority, () =>
      withRetry(() => platform.downloadMedia(ref)),
    );

    if (isDevInternalUrl(url)) {
      console.error(`[mediaSync] Platform trả về URL dev nội bộ: ${url}`);
      if (isOnline() && isValidRemoteMediaUrl(media.fileUrl)) {
        return media.fileUrl;
      }
      throw new Error(`INVALID_URL after download: ${url}`);
    }

    await reportSyncStatus(media.id, ESyncStatus.SYNCED, {
      localChecksum: media.checksum || undefined,
    });
    return url;
  } catch (err) {
    const errorDetail =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: `DOWNLOAD_FAILED: ${errorDetail}`,
    });

    if (isOnline() && isValidRemoteMediaUrl(media.fileUrl)) {
      console.warn(
        `[mediaSync] Download failed for ${media.id}: ${errorDetail}, using remote fileUrl and caching in background`,
      );
      void scheduleDownload(priority + 8, () =>
        withRetry(() => platform.downloadMedia(ref)).catch((bgErr) => {
          console.warn(
            `[mediaSync] Background cache still failing for ${media.id}:`,
            bgErr,
          );
          return "";
        }),
      );
      return media.fileUrl;
    }

    throw err instanceof Error ? err : new Error(errorDetail);
  }
}

/** Tập các listener theo dõi số download đang chạy */
type SyncListener = (count: number) => void;
const listeners = new Set<SyncListener>();

/**
 * Đăng ký listener theo dõi trạng thái đồng bộ media.
 *
 * Listener nhận số lượng download đang chạy (`inFlight.size`).
 * Gọi ngay lập tức với giá trị hiện tại khi đăng ký.
 * Dùng để hiển thị loading indicator khi có media đang sync.
 *
 * @param listener - Hàm callback nhận số download đang chạy
 * @returns Hàm unsubscribe
 */
export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(inFlight.size);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Thông báo tất cả listener về số download hiện tại.
 * Được gọi khi một download bắt đầu hoặc kết thúc.
 */
function notifySyncState() {
  const count = inFlight.size;
  listeners.forEach((l) => l(count));
}

/**
 * Đảm bảo một media item đã được sync về thiết bị — idempotent entry point.
 *
 * Kiểm tra `inFlight` map trước — nếu đã có Promise đang chạy cho media này,
 * trả về Promise đó (không tạo download duplicate).
 *
 * @param media - Media cần đảm bảo đã sync
 * @param options - Tùy chọn: priority download (mặc định 5)
 * @returns Promise resolve với local URL của media sau khi sync xong
 */
export function ensureMediaSynced(
  media: Media,
  options: SyncOptions = {},
): Promise<string> {
  const existing = inFlight.get(media.id);
  if (existing) return existing;

  const task = syncMedia(media, options.priority ?? 5).finally(() => {
    inFlight.delete(media.id);
    notifySyncState();
  });
  inFlight.set(media.id, task);
  notifySyncState();
  return task;
}

/**
 * Prefetch toàn bộ media trong playlist về thiết bị (song song, bỏ qua lỗi).
 *
 * Dùng `Promise.allSettled` để tiếp tục với các media khác dù một số thất bại.
 * Dedup theo mediaId để không download trùng.
 * Priority 4 — cao hơn sync thông thường (5) để playlist hiện tại luôn sẵn sàng.
 *
 * @param mediaList - Danh sách media cần prefetch
 */
export async function prefetchPlaylistMedia(mediaList: Media[]): Promise<void> {
  const unique = new Map<string, Media>();
  for (const media of mediaList) {
    if (media?.id) unique.set(media.id, media);
  }
  await Promise.allSettled(
    [...unique.values()].map((media) =>
      ensureMediaSynced(media, { priority: 4 }),
    ),
  );
}

/**
 * Preload media trong playlist theo chiến lược ưu tiên:
 * - **3 media đầu tiên** (priority 0, 1, 2): Sync song song với priority cao nhất
 *   → Đảm bảo item đầu có thể phát ngay khi playlist bắt đầu
 * - **Các media còn lại** (priority 6): Sync background sau khi 3 đầu xong
 *
 * @param mediaList - Danh sách media cần preload (có thể có trùng id)
 */
export async function preloadPlaylistMedia(mediaList: Media[]): Promise<void> {
  if (!mediaList.length) return;

  const unique: Media[] = [];
  const seen = new Set<string>();
  for (const media of mediaList) {
    if (!media?.id || seen.has(media.id)) continue;
    seen.add(media.id);
    unique.push(media);
  }

  const priority = unique.slice(0, 3);
  const rest = unique.slice(3);

  await Promise.allSettled(
    priority.map((media, i) => ensureMediaSynced(media, { priority: i })),
  );
  if (rest.length) {
    void Promise.allSettled(
      rest.map((media) => ensureMediaSynced(media, { priority: 6 })),
    );
  }
}

/**
 * Xóa toàn bộ media cache của thiết bị và reset trạng thái inFlight.
 *
 * Dùng khi nhận lệnh `CLEAR_CACHE` từ server hoặc khi cần force re-download.
 * Sau khi gọi hàm này, tất cả media sẽ cần được download lại.
 */
export async function clearMediaCache(): Promise<void> {
  inFlight.clear();
  notifySyncState();
  await getPlatform().clearMediaCache();
}

/**
 * Xóa cache của một media item cụ thể và invalidate trên platform.
 *
 * Dùng khi server báo media đã được cập nhật (checksum thay đổi).
 * Platform có thể implement `invalidateMedia` để xóa file local.
 *
 * @param mediaId - ID của media cần invalidate
 */
export async function invalidateCachedMedia(mediaId: string): Promise<void> {
  inFlight.delete(mediaId);
  notifySyncState();
  const platform = getPlatform();
  if (platform.invalidateMedia) {
    await platform.invalidateMedia(mediaId);
  }
}
