function bytesToUuid(bytes: Uint8Array): string {
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] + 0x100).toString(16).slice(1);
  }

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function mathRandomUuid(): string {
  let uuid = "";
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      uuid += "-";
      continue;
    }
    if (i === 14) {
      uuid += "4";
      continue;
    }
    const r = (Math.random() * 16) | 0;
    uuid += (i === 19 ? (r & 0x3) | 0x8 : r).toString(16);
  }
  return uuid;
}

/**
 * Sinh chuỗi định danh ngẫu nhiên chuẩn UUID v4:
 * Ưu tiên sử dụng `crypto.getRandomValues()` cho độ ngẫu nhiên bảo mật cao (cryptographically secure).
 * Nếu môi trường WebView cũ không hỗ trợ thì fallback thuật toán sinh dựa trên `Math.random()`.
 *
 * @returns Chuỗi UUID v4 dạng xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
 */
export function randomUUID(): string {
  const cryptoObj =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;

  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    try {
      const bytes = new Uint8Array(16);
      cryptoObj.getRandomValues(bytes);
      return bytesToUuid(bytes);
    } catch {
      //! WebView lỗi thời / bị chặn — fallback Math.random
    }
  }

  return mathRandomUuid();
}
