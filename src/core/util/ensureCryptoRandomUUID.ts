import { randomUUID } from "./randomId";

type UuidString = `${string}-${string}-${string}-${string}-${string}`;

/**
 * Polyfill tự động cho hàm `crypto.randomUUID()`:
 * Trên một số TV cũ hoặc môi trường WebView Android thấp (dưới Chrome 92),
 * `crypto.randomUUID()` chưa được hỗ trợ sẵn. Hàm này kiểm tra và tự động tiêm
 * polyfill sử dụng thuật toán chuẩn RFC 4122 v4 để đảm bảo sinh UUID an toàn.
 */
export function ensureCryptoRandomUUID(): void {
  const cryptoObj =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (!cryptoObj) return;

  const needsPolyfill =
    typeof (cryptoObj as Crypto & { randomUUID?: unknown }).randomUUID !==
    "function";

  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const forceOnAndroid = /Android/i.test(ua);

  if (!needsPolyfill && !forceOnAndroid) return;

  const polyfill = (): UuidString => randomUUID() as UuidString;

  try {
    Object.defineProperty(cryptoObj, "randomUUID", {
      value: polyfill,
      configurable: true,
      writable: true,
    });
  } catch {
    try {
      (cryptoObj as Crypto & { randomUUID: () => UuidString }).randomUUID =
        polyfill;
    } catch {
      //! Một số WebView khoá object crypto — bỏ qua, randomId vẫn an toàn
    }
  }
}

ensureCryptoRandomUUID();
