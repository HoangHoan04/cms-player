export type PlatformKind = "web" | "electron" | "android";

export interface NativeDeviceInfo {
  screenName?: string;
  macAddress?: string;
  serialNumber?: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  osVersion?: string;
  osSdk?: string;
  osType?: string;
  /** Kiến trúc CPU (x64, arm64...) để chọn đúng gói cài đặt khi cập nhật. */
  arch?: string;
}

/**
 * Chỉ điền field nào đo được thật. Nền tảng nào không đo được thì bỏ trống
 * thay vì trả số xấp xỉ, tránh làm sai lệch dashboard giám sát.
 */
export interface NativeMetrics {
  cpuUsage?: number;
  ramUsage?: number;
  temperature?: number;
  uptimeSec?: number;
  storageTotalMb?: number;
  storageFreeMb?: number;
}

export interface MediaRef {
  id: string;
  url: string;
  checksum: string;
}

export interface CachedMedia {
  /** URL phát được ngay: blob:, cms-media:// hoặc https://appassets... */
  url: string;
  /** false nghĩa là bản cache cũ, checksum đã lệch so với server */
  checksumMatches: boolean;
}

export interface UpdatePayload {
  version?: string;
  url?: string;
  sha512?: string;
  mandatory?: boolean;
}

export class UnsupportedOnPlatformError extends Error {
  constructor(action: string, kind: PlatformKind) {
    super(`Thao tác "${action}" không được hỗ trợ trên nền tảng ${kind}`);
    this.name = "UnsupportedOnPlatformError";
  }
}

export interface NativePlatform {
  readonly kind: PlatformKind;

  getAppVersion(): string;
  /** ID duy nhất mỗi lần cài trên một máy (Electron). */
  getInstallId?(): string;
  /** Android so sánh bản mới bằng versionCode chứ không bằng chuỗi versionName. */
  getAppVersionCode?(): number | undefined;
  getDeviceInfo(): Promise<NativeDeviceInfo>;
  getMetrics(): Promise<NativeMetrics>;

  /** Tra cache local, trả null nếu chưa từng tải media này về. */
  lookupMedia(media: MediaRef): Promise<CachedMedia | null>;
  /** Tải media về lưu trữ local rồi trả URL phát được. */
  downloadMedia(media: MediaRef): Promise<string>;
  clearMediaCache(): Promise<void>;

  /** Ảnh PNG dạng data URL hoặc base64 thuần. */
  screenshot(): Promise<string>;

  reboot(): Promise<void>;
  /** Chỉnh âm lượng ở tầng hệ điều hành (best-effort, âm lượng app xử lý riêng). */
  setSystemVolume(percent: number): Promise<void>;
  setPower(on: boolean): Promise<void>;
  applyUpdate(payload: UpdatePayload): Promise<void>;
  /** Khởi động lại tiến trình app, dùng cho lệnh sau khi đổi cấu hình. */
  restartApp(): Promise<void>;

  /**
   * Báo địa chỉ server hiện tại xuống lớp native. Luồng tải bản cập nhật chạy
   * ngoài tầng web nên phải biết server nào đang dùng.
   */
  setApiBaseUrl?(url: string): void | Promise<void>;
  /** Electron ghi runtime-config.json ra userData. */
  saveRuntimeConfig?(payload: {
    apiBaseUrl: string;
    deviceLabel?: string;
  }): Promise<void>;
}
