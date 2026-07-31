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
  arch?: string;
}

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
  url: string;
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
  getInstallId?(): string;
  getAppVersionCode?(): number | undefined;
  getDeviceInfo(): Promise<NativeDeviceInfo>;
  getMetrics(): Promise<NativeMetrics>;
  lookupMedia(media: MediaRef): Promise<CachedMedia | null>;
  downloadMedia(media: MediaRef): Promise<string>;
  clearMediaCache(): Promise<void>;
  /** Optional: remove a single corrupt cache entry. */
  invalidateMedia?(mediaId: string): Promise<void>;
  screenshot(): Promise<string>;
  reboot(): Promise<void>;
  setSystemVolume(percent: number): Promise<void>;
  setPower(on: boolean): Promise<void>;
  applyUpdate(payload: UpdatePayload): Promise<void>;
  restartApp(): Promise<void>;
  setApiBaseUrl?(url: string): void | Promise<void>;
  saveRuntimeConfig?(payload: {
    apiBaseUrl: string;
    deviceName?: string;
  }): Promise<void>;
}
