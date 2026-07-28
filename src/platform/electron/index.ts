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
    lookupMedia: (media) => bridge.lookupMedia(media),
    downloadMedia: (media) => bridge.downloadMedia(media),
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
