import type {
  AppUpdateProgress,
  CachedMedia,
  DesktopSettings,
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
  invalidateMedia?: (mediaId: string) => Promise<void>;
  screenshot(): Promise<string>;
  reboot(): Promise<void>;
  setSystemVolume(percent: number): Promise<void>;
  setPower(on: boolean): Promise<void>;
  applyUpdate(payload: UpdatePayload): Promise<void>;
  restartApp(): Promise<void>;
  setApiBaseUrl(url: string): Promise<void>;
  saveRuntimeConfig(payload: {
    apiBaseUrl: string;
    deviceName?: string;
  }): Promise<void>;
  // Vỏ bản cũ chưa có các hàm dưới đây
  getDesktopSettings?(): Promise<DesktopSettings>;
  saveDesktopSettings?(settings: DesktopSettings): Promise<void>;
  toggleFullscreen?(): Promise<void>;
  onUpdateProgress?(
    listener: (progress: AppUpdateProgress | null) => void,
  ): () => void;
}

declare global {
  interface Window {
    cmsNative?: CmsNativeBridge;
  }
}

function needsFallback(urlString: string): boolean {
  if (!urlString) return true;
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "10.0.2.2" ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.protocol === "appassets:"
    );
  } catch {
    return urlString.startsWith("appassets://");
  }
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
          return media.url || "";
        });
    },

    clearMediaCache: () => bridge.clearMediaCache(),
    invalidateMedia: (mediaId) =>
      bridge.invalidateMedia
        ? bridge.invalidateMedia(mediaId)
        : Promise.resolve(),
    screenshot: () => bridge.screenshot(),
    reboot: () => bridge.reboot(),
    setSystemVolume: (percent) => bridge.setSystemVolume(percent),
    setPower: (on) => bridge.setPower(on),
    applyUpdate: (payload) => bridge.applyUpdate(payload),
    restartApp: () => bridge.restartApp(),
    setApiBaseUrl: (url) => void bridge.setApiBaseUrl(url),
    saveRuntimeConfig: (payload) => bridge.saveRuntimeConfig?.(payload),
    getDesktopSettings: bridge.getDesktopSettings,
    saveDesktopSettings: bridge.saveDesktopSettings,
    toggleFullscreen: bridge.toggleFullscreen,
    onUpdateProgress: bridge.onUpdateProgress,
  };
}
