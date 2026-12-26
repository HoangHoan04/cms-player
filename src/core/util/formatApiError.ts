import axios from "axios";
import { DevicePendingActivationError } from "../auth/deviceAuth";
import { getApiBaseUrl } from "../config/runtimeConfig";

export const API_ERROR_CODES = {
  DEVICE_PENDING_ACTIVATION: "DEVICE_PENDING_ACTIVATION",
} as const;
export type ApiErrorCode =
  (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

/**
 * Trích xuất mã lỗi nghiệp vụ (business error code) từ response của server CMS (nếu có).
 * Ví dụ: "DEVICE_PENDING_ACTIVATION", "PAIRING_CODE_EXPIRED", v.v.
 *
 * @param err Lỗi bắt được từ try/catch
 * @returns Chuỗi mã lỗi hoặc null
 */
export function extractApiErrorCode(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const body = err.response?.data as Record<string, unknown> | undefined;
  if (typeof body?.errorCode === "string") return body.errorCode;
  return null;
}

/**
 * Định dạng thông báo lỗi API sang tiếng Việt thân thiện, dễ hiểu cho người vận hành màn hình:
 * - Phân biệt lỗi mất mạng (offline/timeout/connection refused).
 * - Phân biệt lỗi HTTP 401 (chưa duyệt kích hoạt, token hết hạn).
 * - Phân biệt lỗi HTTP 403, 404, 500.
 *
 * @param err Đối tượng lỗi
 * @param context Ngữ cảnh xảy ra lỗi (ví dụ: "pairing", "heartbeat", "resolve-content")
 * @returns Chuỗi thông báo lỗi tiếng Việt
 */
export function formatApiError(err: unknown, context?: string): string {
  if (context) console.warn(`[${context}]`, err);

  if (!axios.isAxiosError(err)) {
    return `${(err as Error)?.message || "Lỗi không xác định"}`;
  }

  if (!err.response) {
    const code = err.code ?? "ERR_NETWORK";
    if (code === "ECONNABORTED" || err.code === "ETIMEDOUT") {
      return `Hết thời gian chờ khi kết nối ${getApiBaseUrl()}. Kiểm tra mạng và địa chỉ máy chủ.`;
    }
    if (code === "ERR_NETWORK" || code === "ERR_CONNECTION_REFUSED") {
      return `Máy chủ không phản hồi. Kiểm tra mạng của thiết bị, hoặc sửa địa chỉ nếu máy chủ đã đổi.`;
    }
    return `Lỗi mạng (${code}): ${err.message}`;
  }

  const status = err.response.status;
  const url = err.config?.url ?? "";
  const errorCode = extractApiErrorCode(err);

  const body = err.response.data as
    | { message?: string | string[]; error?: string }
    | undefined;
  const rawMsg = body?.message;
  const serverMsg = Array.isArray(rawMsg)
    ? rawMsg.join(", ")
    : typeof rawMsg === "string"
      ? rawMsg
      : (body?.error ?? "");

  if (status === 401) {
    if (errorCode === API_ERROR_CODES.DEVICE_PENDING_ACTIVATION) {
      return `Thiết bị chưa được admin kích hoạt. Vào trang quản trị, mục Chờ duyệt, rồi bấm Duyệt.`;
    }
    if (serverMsg.includes("hết hạn") || serverMsg.includes("expired")) {
      return `Phiên đăng nhập hết hạn. Đang thử làm mới token...`;
    }
    if (serverMsg) return `Xác thực thất bại (401): ${serverMsg}`;
    return `Xác thực thất bại (401). Hãy khởi động lại trình phát.`;
  }

  if (status === 404) {
    if (/cannot get/i.test(serverMsg) || /not found/i.test(serverMsg)) {
      const base = getApiBaseUrl();
      if (base.startsWith("http://")) {
        return `Máy chủ yêu cầu HTTPS. Vào cài đặt (Ctrl+Alt+Shift+S) đổi địa chỉ sang https.`;
      }
      return `Địa chỉ máy chủ chưa đúng (404) tại ${base}${url}. Kiểm tra lại trong cài đặt.`;
    }
    if (serverMsg.includes("Thiết bị")) {
      return `Thiết bị không tồn tại trên máy chủ (404). Cần ghép nối lại.`;
    }
    if (serverMsg) return `Không tìm thấy (404): ${serverMsg}`;
    return `Lỗi 404 tại ${url}. Địa chỉ máy chủ: ${getApiBaseUrl()}`;
  }

  if (status === 403) {
    return `Không có quyền truy cập (403)${serverMsg ? ": " + serverMsg : ""}`;
  }

  if (status >= 500) {
    return `Máy chủ báo lỗi ${status}${serverMsg ? ": " + serverMsg + "." : ". Máy chủ đang gặp sự cố."}`;
  }

  if (serverMsg) return `Lỗi ${status}: ${serverMsg}`;
  return `Lỗi ${status} tại ${url}`;
}

/** Nhận cả lỗi axios gốc lẫn `ApiError` của content resolver, vốn mang sẵn `errorCode` */
export function isPendingActivationError(err: unknown): boolean {
  if (err instanceof DevicePendingActivationError) return true;
  const code =
    extractApiErrorCode(err) ?? (err as { errorCode?: string })?.errorCode;
  return code === API_ERROR_CODES.DEVICE_PENDING_ACTIVATION;
}
