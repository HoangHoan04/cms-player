/**
 * Cầu nối tới lớp native Android.
 *
 * `@JavascriptInterface` chỉ truyền được kiểu nguyên thuỷ và chạy đồng bộ, nên
 * mọi tác vụ dài (tải media, chụp màn hình, cài bản cập nhật) đi qua một hàm
 * `invoke` duy nhất: JS gửi requestId, native làm việc ở background thread rồi
 * gọi ngược `window.__cmsNativeResolve` để trả kết quả.
 */
export interface AndroidBridge {
  getMacAddress?: () => string;
  getDeviceModel?: () => string;
  getManufacturer?: () => string;
  getBrand?: () => string;
  getOsVersion?: () => string;
  getSdkVersion?: () => string;
  getScreenName?: () => string;
  getSerialNumber?: () => string;
  getAbi?: () => string;
  getAppVersion?: () => string;
  getVersionCode?: () => string;
  getMetricsJson?: () => string;
  invoke?: (requestId: string, method: string, argsJson: string) => void;
}

type PendingCall = {
  resolve: (value: string) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

declare global {
  interface Window {
    Android?: AndroidBridge;
    __cmsNativeResolve?: (
      requestId: string,
      ok: boolean,
      payload: string,
    ) => void;
  }
}

const pending = new Map<string, PendingCall>();
let requestCounter = 0;
let resolverInstalled = false;

function installResolver() {
  if (resolverInstalled) return;
  resolverInstalled = true;

  window.__cmsNativeResolve = (requestId, ok, payload) => {
    const call = pending.get(requestId);
    if (!call) return;

    pending.delete(requestId);
    clearTimeout(call.timer);

    if (ok) call.resolve(payload);
    else call.reject(new Error(payload || "Lệnh native thất bại"));
  };
}

export function invokeNative(
  bridge: AndroidBridge,
  method: string,
  args: unknown = {},
  timeoutMs = 10 * 60_000,
): Promise<string> {
  if (!bridge.invoke) {
    return Promise.reject(
      new Error(`Bản native Android hiện tại chưa hỗ trợ "${method}"`),
    );
  }

  installResolver();
  const requestId = `req-${++requestCounter}-${Date.now()}`;

  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error(`Lệnh native "${method}" quá thời gian chờ`));
    }, timeoutMs);

    pending.set(requestId, { resolve, reject, timer });

    try {
      bridge.invoke!(requestId, method, JSON.stringify(args));
    } catch (err) {
      pending.delete(requestId);
      clearTimeout(timer);
      reject(err as Error);
    }
  });
}

export function parseJsonSafely<T>(raw: string, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
