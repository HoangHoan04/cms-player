import { apiClient } from "../../api/client";
import { API_ENDPOINTS } from "../../services";
import type { ResolvedContent } from "../../types/domain";
import { EContentType } from "../../types/enums";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import { extractApiErrorCode, formatApiError } from "../util/formatApiError";

/**
 * Lỗi API có cấu trúc, mang thêm `errorCode` từ response body.
 *
 * Dùng để phân biệt các lỗi có thể xử lý được theo nghiệp vụ
 * (VD: `DEVICE_NOT_ACTIVATED` → hiển thị màn hình chờ kích hoạt)
 * với các lỗi mạng thông thường.
 */
export class ApiError extends Error {
  readonly errorCode: string | null;
  constructor(message: string, errorCode: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.errorCode = errorCode;
  }
}

/**
 * Tạo "chữ ký" (fingerprint) để so sánh xem nội dung có thay đổi không.
 *
 * Thay vì so sánh toàn bộ object, hàm này chỉ lấy các trường quan trọng
 * ảnh hưởng đến việc hiển thị. Khi signature thay đổi → trigger re-render.
 *
 * Với nội dung **emergency**: lấy id, mediaId và validUntil.
 * Với nội dung **playlist thường**: lấy id, updatedHint và danh sách item
 *   (id, mediaId, sortOrder, zoneId, displayDuration, fileUrl, checksum).
 *
 * @param content - Nội dung đã resolve từ server
 * @returns Chuỗi JSON đại diện cho trạng thái nội dung
 */
export function contentSignature(content: ResolvedContent): string {
  if (content.type === EContentType.EMERGENCY || content.emergency) {
    return JSON.stringify({
      type: content.type,
      id: content.emergency?.id ?? null,
      mediaId:
        content.emergency?.mediaId ?? content.emergency?.media?.id ?? null,
      validUntil: content.validUntil ?? null,
    });
  }

  const playlist = content.playlist;
  const items = playlist?.items ?? [];
  return JSON.stringify({
    type: content.type,
    id: playlist?.id ?? null,
    updatedHint: content.validUntil ?? null,
    items: items.map((i) => ({
      id: i.id,
      mediaId: i.media?.id,
      sortOrder: i.sortOrder,
      zoneId: i.zoneId,
      displayDuration: i.displayDuration,
      fileUrl: i.media?.fileUrl,
      checksum: i.media?.checksum,
    })),
  });
}

/**
 * Lấy nội dung hiện tại của thiết bị từ server (hoặc từ cache offline).
 *
 * Sử dụng **HTTP ETag** để tối ưu băng thông:
 * - Gửi header `If-None-Match` với ETag từ lần fetch trước
 * - Server trả 304 Not Modified → dùng lại cache trong localStorage
 * - Server trả 200 với data mới → cập nhật cache và ETag
 *
 * **Offline fallback**: Nếu không lấy được từ server (mạng lỗi, timeout),
 * hàm sẽ tự động dùng data từ localStorage cache (lần fetch thành công gần nhất).
 * Nếu cả hai đều thất bại, ném `ApiError` với error code từ server.
 *
 * @returns Nội dung đã resolve (playlist, layout, emergency...) của thiết bị
 * @throws `Error` nếu chưa có deviceId (chưa ghép nối)
 * @throws `ApiError` nếu fetch thất bại và không có cache
 */
export async function resolveCurrentContent(): Promise<ResolvedContent> {
  const creds = getStoredCredentials();
  if (!creds?.deviceId)
    throw new Error("Chưa có deviceId — cần ghép nối thiết bị");

  const cacheKey = `resolved_content_${creds.deviceId}`;
  const etagKey = `resolved_content_etag_${creds.deviceId}`;

  try {
    const etag = localStorage.getItem(etagKey) || undefined;
    const response = await apiClient.get<{ data?: ResolvedContent }>(
      API_ENDPOINTS.DEVICE.RESOLVE_CONTENT(creds.deviceId),
      {
        headers: etag ? { "If-None-Match": etag } : undefined,
        validateStatus: (status) =>
          (status >= 200 && status < 300) || status === 304,
      },
    );

    if (response.status === 304) {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached) as ResolvedContent;
      }
    }

    const resolved = (response.data.data ?? response.data) as ResolvedContent;
    localStorage.setItem(cacheKey, JSON.stringify(resolved));
    const newEtag = response.headers?.etag || response.headers?.ETag;
    if (newEtag) localStorage.setItem(etagKey, String(newEtag));
    return resolved;
  } catch (err) {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      console.warn("[resolver] Lấy dữ liệu từ offline cache do lỗi mạng:", err);
      try {
        return JSON.parse(cached) as ResolvedContent;
      } catch (parseErr) {
        console.error("[resolver] Lỗi parse offline cache:", parseErr);
      }
    }
    throw new ApiError(
      formatApiError(err, "resolve-content"),
      extractApiErrorCode(err),
    );
  }
}

/** Interface điều khiển vòng lặp content resolver */
export interface ContentResolverLoop {
  /** Dừng vòng lặp polling và timer validUntil */
  stop: () => void;
  /** Force refresh ngay lập tức, bỏ qua signature check */
  refresh: () => Promise<void>;
  /** Thông báo trạng thái WebSocket để điều chỉnh tần suất polling */
  setSocketConnected: (connected: boolean) => void;
}

/**
 * Khởi động vòng lặp liên tục giám sát và cập nhật nội dung hiển thị.
 *
 * **Cơ chế phát hiện thay đổi**:
 * Dùng `contentSignature()` để so sánh — chỉ gọi `onContentChanged` khi
 * signature thực sự thay đổi, tránh re-render không cần thiết.
 *
 * **Tần suất polling thích ứng**:
 * - Khi WebSocket **connected**: poll theo `backupPeriod` (thưa hơn, vì có push)
 * - Khi WebSocket **disconnected**: poll theo `fastPeriod` (max 30s, dày hơn để bù)
 *
 * **Timer validUntil**:
 * Nếu nội dung có trường `validUntil` (VD: playlist sự kiện có thời hạn),
 * tự động schedule refresh vào đúng thời điểm hết hạn + 500ms buffer.
 * Timer bị cap tối đa 6 giờ để tránh setTimeout overflow.
 *
 * **Tránh chạy đồng thời**: Flag `running` ngăn nhiều tick chạy song song.
 *
 * @param onContentChanged - Callback được gọi khi phát hiện nội dung thay đổi
 * @param intervalMs - Khoảng thời gian polling (ms), mặc định từ `runtimeConfig.contentPollIntervalSec`
 * @param onError - Callback khi resolve thất bại (để UI hiển thị lỗi)
 * @returns Object điều khiển vòng lặp (stop, refresh, setSocketConnected)
 */
export function startContentResolverLoop(
  onContentChanged: (content: ResolvedContent) => void | Promise<void>,
  intervalMs?: number,
  onError?: (err: Error) => void,
): ContentResolverLoop {
  const backupPeriod =
    intervalMs ?? getRuntimeConfig().contentPollIntervalSec * 1000;
  const fastPeriod = Math.min(30_000, backupPeriod);

  let lastSignature = "";
  let running = false;
  let socketConnected = false;
  let validUntilTimer: ReturnType<typeof setTimeout> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  /** Xóa timer validUntil nếu đang chạy */
  const clearValidUntilTimer = () => {
    if (validUntilTimer) {
      clearTimeout(validUntilTimer);
      validUntilTimer = null;
    }
  };

  /**
   * Đặt timer để tự động refresh khi nội dung hết hạn.
   * Chỉ chạy nếu nội dung có trường `validUntil`.
   */
  const scheduleValidUntil = (content: ResolvedContent) => {
    clearValidUntilTimer();
    if (!content.validUntil) return;
    const at = Date.parse(content.validUntil);
    if (Number.isNaN(at)) return;
    const delay = Math.max(1_000, at - Date.now() + 500);
    const capped = Math.min(delay, 6 * 60 * 60 * 1000);
    validUntilTimer = setTimeout(() => {
      void tick(true);
    }, capped);
  };

  /**
   * Một lần "tick" — fetch nội dung, so sánh signature, trigger callback nếu thay đổi.
   * @param force - Nếu `true`, bỏ qua kiểm tra signature (luôn gọi onContentChanged)
   */
  const tick = async (force = false) => {
    if (running) return;
    running = true;

    try {
      const content = await resolveCurrentContent();
      const signature = contentSignature(content);

      if (force || signature !== lastSignature) {
        lastSignature = signature;
        await onContentChanged(content);
      }
      scheduleValidUntil(content);
    } catch (err) {
      console.error("[resolver] Lỗi resolve nội dung:", err);
      onError?.(err instanceof Error ? err : new ApiError(String(err)));
    } finally {
      running = false;
    }
  };

  /**
   * Khởi động lại interval với tần suất phù hợp trạng thái WebSocket.
   * Được gọi khi WebSocket connect/disconnect.
   */
  const restartInterval = () => {
    if (timer) clearInterval(timer);
    const period = socketConnected ? backupPeriod : fastPeriod;
    timer = setInterval(() => void tick(), period);
  };

  void tick();
  restartInterval();

  return {
    /** Dừng polling và validUntil timer */
    stop: () => {
      if (timer) clearInterval(timer);
      clearValidUntilTimer();
    },
    /** Force refresh ngay, reset signature để luôn trigger onContentChanged */
    refresh: async () => {
      lastSignature = "";
      await tick(true);
    },
    /** Cập nhật trạng thái WebSocket và điều chỉnh tần suất polling tương ứng */
    setSocketConnected: (connected: boolean) => {
      socketConnected = connected;
      restartInterval();
    },
  };
}
