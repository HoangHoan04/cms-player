import axios from "axios";
import { DevicePendingActivationError } from "../auth/deviceAuth";
import { getApiBaseUrl } from "../config/runtimeConfig";

/** Các error code cố định mà API trả về trong `response.data.errorCode`. */
export const API_ERROR_CODES = {
  DEVICE_PENDING_ACTIVATION: "DEVICE_PENDING_ACTIVATION",
} as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

/**
 * Đọc `errorCode` từ response body của AxiosError.
 * Server phải trả về field `errorCode` trong JSON body.
 */
export function extractApiErrorCode(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const body = err.response?.data as Record<string, unknown> | undefined;
  if (typeof body?.errorCode === "string") return body.errorCode;
  return null;
}

export function formatApiError(err: unknown, context?: string): string {
  const prefix = context ? `[${context}] ` : "";

  if (!axios.isAxiosError(err)) {
    return `${prefix}${(err as Error)?.message || "Lỗi không xác định"}`;
  }

  if (!err.response) {
    const code = err.code ?? "ERR_NETWORK";
    if (code === "ECONNABORTED" || err.code === "ETIMEDOUT") {
      return `${prefix}Hết thời gian chờ khi kết nối ${getApiBaseUrl()}. Kiểm tra mạng và địa chỉ server.`;
    }
    if (code === "ERR_NETWORK" || code === "ERR_CONNECTION_REFUSED") {
      return `${prefix}Không thể kết nối server tại ${getApiBaseUrl()}. Kiểm tra mạng, địa chỉ API và HTTPS.`;
    }
    return `${prefix}Lỗi mạng (${code}): ${err.message}`;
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
    // Map theo errorCode trước — không phụ thuộc vào nội dung message
    if (errorCode === API_ERROR_CODES.DEVICE_PENDING_ACTIVATION) {
      return `${prefix}Thiết bị chưa được admin kích hoạt. Đăng nhập CMS Admin → Thiết bị → Phê duyệt.`;
    }
    if (serverMsg.includes("hết hạn") || serverMsg.includes("expired")) {
      return `${prefix}Phiên đăng nhập hết hạn. Đang thử làm mới token...`;
    }
    if (serverMsg) return `${prefix}Xác thực thất bại (401): ${serverMsg}`;
    return `${prefix}Xác thực thất bại (401) — token không hợp lệ. Thử khởi động lại player.`;
  }

  if (status === 404) {
    if (/cannot get/i.test(serverMsg) || /not found/i.test(serverMsg)) {
      const base = getApiBaseUrl();
      if (base.startsWith("http://")) {
        return `${prefix}Server từ chối HTTP — cần dùng HTTPS. Vào cài đặt (Ctrl+Alt+Shift+S) đổi URL sang https://...`;
      }
      return `${prefix}Đường dẫn API sai (404) tại ${base}${url}. Kiểm tra lại URL server trong cài đặt.`;
    }
    if (serverMsg.includes("Thiết bị")) {
      return `${prefix}Thiết bị không tồn tại trên server (404). Cần ghép nối lại.`;
    }
    if (serverMsg) return `${prefix}Không tìm thấy (404): ${serverMsg}`;
    return `${prefix}Lỗi 404 tại ${url} — route không tồn tại. URL server: ${getApiBaseUrl()}`;
  }

  if (status === 403) {
    return `${prefix}Không có quyền truy cập (403)${serverMsg ? ": " + serverMsg : ""}`;
  }

  if (status >= 500) {
    return `${prefix}Lỗi server (${status})${serverMsg ? ": " + serverMsg : " — server đang gặp sự cố, thử lại sau."}`;
  }

  if (serverMsg) return `${prefix}Lỗi ${status}: ${serverMsg}`;
  return `${prefix}Lỗi ${status} tại ${url}`;
}

/**
 * Kiểm tra lỗi có phải do thiết bị chưa được kích hoạt không.
 * - AxiosError: kiểm tra errorCode `DEVICE_PENDING_ACTIVATION` từ response body.
 * - DevicePendingActivationError: typed error từ waitForPairingCompletion.
 */
export function isPendingActivationError(err: unknown): boolean {
  // Case 1: typed error từ waitForPairingCompletion (token consumed, không có AxiosError)
  if (err instanceof DevicePendingActivationError) return true;
  // Case 2: AxiosError — check errorCode chính xác từ response body
  if (axios.isAxiosError(err)) {
    return extractApiErrorCode(err) === API_ERROR_CODES.DEVICE_PENDING_ACTIVATION;
  }
  return false;
}

/**
 * @deprecated Dùng `isPendingActivationError(err)` nhận error object thay thế.
 * Hàm này chỉ được giữ lại để không break code cũ — sẽ xóa trong lần refactor tiếp theo.
 */
export function isPendingActivationMessage(message: string): boolean {
  return message.includes("chờ admin kích hoạt");
}
