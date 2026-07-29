import type {
  CachedMedia,
  MediaRef,
  NativeDeviceInfo,
  NativeMetrics,
  NativePlatform,
  UpdatePayload,
} from "../types";

export interface CmsNativeBridge {
  readonly kind: "electron";
  readonly appVersion: string;
  readonly installId: string;
  readonly osType: string;
  getDeviceInfo(): Promise<NativeDeviceInfo>;
  getMetrics(): Promise<NativeMetrics>;
  lookupMedia(media: MediaRef): Promise<CachedMedia | null>;
  downloadMedia(media: MediaRef): Promise<string>;
  clearMediaCache(): Promise<void>;
  screenshot(): Promise<string>;
  reboot(): Promise<void>;
  setSystemVolume(percent: number): Promise<void>;
  setPower(on: boolean): Promise<void>;
  applyUpdate(payload: UpdatePayload): Promise<void>;
  restartApp(): Promise<void>;
  setApiBaseUrl(url: string): Promise<void>;
  saveRuntimeConfig(payload: {
    apiBaseUrl: string;
    deviceLabel?: string;
  }): Promise<void>;
}

declare global {
  interface Window {
    cmsNative?: CmsNativeBridge;
  }
}

// Helper kiểm tra URL có cần fallback không
function needsFallback(url: string): boolean {
  return (
    !url ||
    url.includes("10.0.2.2") ||
    url.includes("appassets://") ||
    url.includes("localhost") ||
    url.includes("127.0.0.1")
  );
}

export function createElectronPlatform(
  bridge: CmsNativeBridge,
): NativePlatform {
  return {
    kind: "electron",

    getAppVersion: () => bridge.appVersion,

    getInstallId: () => bridge.installId,

    async getDeviceInfo(): Promise<NativeDeviceInfo> {
      const info = await bridge.getDeviceInfo();
      return { osType: bridge.osType, ...info };
    },

    getMetrics: () => bridge.getMetrics(),

    lookupMedia: async (media) => {
      try {
        const result = await bridge.lookupMedia(media);
        // KIỂM TRA URL CACHE
        if (result && result.url && needsFallback(result.url)) {
          console.warn(
            `[ElectronPlatform] Cache URL không hợp lệ: ${result.url}, bỏ qua cache`,
          );
          await bridge.clearMediaCache();
          return null;
        }
        return result;
      } catch (error) {
        console.error("[ElectronPlatform] lookupMedia error:", error);
        return null;
      }
    },

    downloadMedia: (media) => {
      return bridge
        .downloadMedia(media)
        .then((url: string) => {
          // KIỂM TRA URL TRẢ VỀ
          if (needsFallback(url)) {
            console.error(
              `[ElectronPlatform] downloadMedia trả về URL không hợp lệ: ${url}`,
            );
            throw new Error(`Download media returned invalid URL: ${url}`);
          }
          return url;
        })
        .catch((error) => {
          console.error("[ElectronPlatform] downloadMedia error:", error);
          // Fallback: trả về URL gốc
          return media.url || "";
        });
    },

    clearMediaCache: () => bridge.clearMediaCache(),
    screenshot: () => bridge.screenshot(),
    reboot: () => bridge.reboot(),
    setSystemVolume: (percent) => bridge.setSystemVolume(percent),
    setPower: (on) => bridge.setPower(on),
    applyUpdate: (payload) => bridge.applyUpdate(payload),
    restartApp: () => bridge.restartApp(),
    setApiBaseUrl: (url) => void bridge.setApiBaseUrl(url),
    saveRuntimeConfig: (payload) => bridge.saveRuntimeConfig?.(payload),
  };
}
