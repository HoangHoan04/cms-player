import axios from "axios";
import { getApiBaseUrl } from "../config/runtimeConfig";

/**
 * Chuyển lỗi axios/network thành thông báo tiếng Việt rõ ràng,
 * bao gồm HTTP status, endpoint và nội dung lỗi từ server.
 * Dùng chung cho resolver, auth, heartbeat, v.v.
 */
export function formatApiError(err: unknown, context?: string): string {
  const prefix = context ? `[${context}] ` : "";

  if (!axios.isAxiosError(err)) {
    return `${prefix}${(err as Error)?.message || "Lỗi không xác định"}`;
  }

  // Lỗi mạng (không có response)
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

  // Lấy message từ body server trả về
  const body = err.response.data as
    | { message?: string | string[]; error?: string }
    | undefined;
  const rawMsg = body?.message;
  const serverMsg = Array.isArray(rawMsg)
    ? rawMsg.join(", ")
    : typeof rawMsg === "string"
      ? rawMsg
      : body?.error ?? "";

  // HTTP 401 — xác thực thất bại
  if (status === 401) {
    if (serverMsg.includes("PENDING_ACTIVATION") || serverMsg.includes("chưa được kích hoạt")) {
      return `${prefix}Thiết bị chưa được admin kích hoạt. Đăng nhập CMS Admin → Thiết bị → Phê duyệt.`;
    }
    if (serverMsg.includes("hết hạn") || serverMsg.includes("expired")) {
      return `${prefix}Phiên đăng nhập hết hạn. Đang thử làm mới token...`;
    }
    if (serverMsg) return `${prefix}Xác thực thất bại (401): ${serverMsg}`;
    return `${prefix}Xác thực thất bại (401) — token không hợp lệ. Thử khởi động lại player.`;
  }

  // HTTP 404 — không tìm thấy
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

  // HTTP 403
  if (status === 403) {
    return `${prefix}Không có quyền truy cập (403)${serverMsg ? ": " + serverMsg : ""}`;
  }

  // HTTP 5xx
  if (status >= 500) {
    return `${prefix}Lỗi server (${status})${serverMsg ? ": " + serverMsg : " — server đang gặp sự cố, thử lại sau."}`;
  }

  // Các lỗi khác
  if (serverMsg) return `${prefix}Lỗi ${status}: ${serverMsg}`;
  return `${prefix}Lỗi ${status} tại ${url}`;
}

/** Kiểm tra xem message lỗi có phải từ PENDING_ACTIVATION không */
export function isPendingActivationMessage(message: string): boolean {
  return (
    message.includes("chưa được admin kích hoạt") ||
    message.includes("chưa được kích hoạt") ||
    message.includes("PENDING_ACTIVATION") ||
    message.includes("chờ duyệt kích hoạt")
  );
}
