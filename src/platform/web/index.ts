import {
  clearCachedMedia,
  downloadAndCacheMedia,
  lookupCachedMedia,
} from "./mediaCache";
import { UnsupportedOnPlatformError } from "../types";
import type {
  CachedMedia,
  MediaRef,
  NativeDeviceInfo,
  NativeMetrics,
  NativePlatform,
} from "../types";
import { captureScreenshotFromDom } from "./domScreenshot";

declare global {
  interface Window {
    webOS?: {
      deviceInfo?: (
        cb: (info: { modelName?: string; platformVersion?: string }) => void,
      ) => void;
    };
  }
}

function readWebOsInfo(): Promise<NativeDeviceInfo> {
  if (!window.webOS?.deviceInfo) return Promise.resolve({});

  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve({}), 2000);
    try {
      window.webOS!.deviceInfo!((info) => {
        clearTimeout(timeout);
        resolve({
          model: info.modelName,
          osVersion: info.platformVersion,
          osType: "WEB_OS",
          manufacturer: "LG",
          brand: "LG",
        });
      });
    } catch {
      clearTimeout(timeout);
      resolve({});
    }
  });
}

async function readStorageEstimate(): Promise<NativeMetrics> {
  if (!navigator.storage?.estimate) return {};
  try {
    const estimate = await navigator.storage.estimate();
    const total = estimate.quota
      ? Math.round(estimate.quota / (1024 * 1024))
      : undefined;
    const used = estimate.usage
      ? Math.round(estimate.usage / (1024 * 1024))
      : undefined;

    return {
      storageTotalMb: total,
      storageFreeMb:
        total != null && used != null ? Math.max(0, total - used) : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Nền tảng trình duyệt thuần. Không đo được CPU/RAM/nhiệt độ thật nên các field
 * đó để trống — chỉ vỏ native (Electron/Android) mới điền được.
 */
export const webPlatform: NativePlatform = {
  kind: "web",

  getAppVersion() {
    return import.meta.env.VITE_APP_VERSION ?? "1.0.0";
  },

  getDeviceInfo(): Promise<NativeDeviceInfo> {
    return readWebOsInfo();
  },

  getMetrics(): Promise<NativeMetrics> {
    return readStorageEstimate();
  },

  lookupMedia(media: MediaRef): Promise<CachedMedia | null> {
    return lookupCachedMedia(media);
  },

  downloadMedia(media: MediaRef): Promise<string> {
    return downloadAndCacheMedia(media);
  },

  clearMediaCache(): Promise<void> {
    return clearCachedMedia();
  },

  screenshot(): Promise<string> {
    return captureScreenshotFromDom();
  },

  reboot(): Promise<void> {
    return Promise.reject(new UnsupportedOnPlatformError("REBOOT", "web"));
  },

  setSystemVolume(): Promise<void> {
    return Promise.resolve();
  },

  setPower(): Promise<void> {
    return Promise.reject(new UnsupportedOnPlatformError("POWER", "web"));
  },

  applyUpdate(): Promise<void> {
    return Promise.reject(new UnsupportedOnPlatformError("UPDATE_APP", "web"));
  },

  restartApp(): Promise<void> {
    window.location.reload();
    return Promise.resolve();
  },
};
