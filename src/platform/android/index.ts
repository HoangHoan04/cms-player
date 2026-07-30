import type {
  CachedMedia,
  MediaRef,
  NativeDeviceInfo,
  NativeMetrics,
  NativePlatform,
  UpdatePayload,
} from "../types";
import { invokeNative, parseJsonSafely, type AndroidBridge } from "./bridge";

function emptyToUndefined(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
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

export function createAndroidPlatform(bridge: AndroidBridge): NativePlatform {
  return {
    kind: "android",

    getAppVersion() {
      return (
        emptyToUndefined(bridge.getAppVersion?.()) ??
        import.meta.env.VITE_APP_VERSION ??
        "1.0.0"
      );
    },

    getAppVersionCode() {
      const raw = emptyToUndefined(bridge.getVersionCode?.());
      const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
      return Number.isFinite(parsed) ? parsed : undefined;
    },

    getDeviceInfo(): Promise<NativeDeviceInfo> {
      return Promise.resolve({
        screenName: emptyToUndefined(bridge.getScreenName?.()),
        macAddress: emptyToUndefined(bridge.getMacAddress?.()),
        serialNumber: emptyToUndefined(bridge.getSerialNumber?.()),
        manufacturer: emptyToUndefined(bridge.getManufacturer?.()),
        brand: emptyToUndefined(bridge.getBrand?.()),
        model: emptyToUndefined(bridge.getDeviceModel?.()),
        osVersion: emptyToUndefined(bridge.getOsVersion?.()),
        osSdk: emptyToUndefined(bridge.getSdkVersion?.()),
        osType: "ANDROID",
        arch: emptyToUndefined(bridge.getAbi?.()),
      });
    },

    getMetrics(): Promise<NativeMetrics> {
      const raw = bridge.getMetricsJson?.();
      return Promise.resolve(
        raw ? parseJsonSafely<NativeMetrics>(raw, {}) : {},
      );
    },

    async lookupMedia(media: MediaRef): Promise<CachedMedia | null> {
      try {
        const raw = await invokeNative(bridge, "lookupMedia", media, 30_000);
        const result = parseJsonSafely<CachedMedia | null>(raw, null);

        if (result && result.url) {
          if (needsFallback(result.url)) {
            console.warn(
              `[AndroidPlatform] Cache URL không hợp lệ: ${result.url}, bỏ qua cache`,
            );
            await this.clearMediaCache();
            return null;
          }
        }

        return result;
      } catch (error) {
        console.error("[AndroidPlatform] lookupMedia error:", error);
        return null;
      }
    },

    downloadMedia(media: MediaRef): Promise<string> {
      return invokeNative(bridge, "downloadMedia", media)
        .then((url: string) => {
          if (needsFallback(url)) {
            console.error(
              `[AndroidPlatform] downloadMedia trả về URL không hợp lệ: ${url}`,
            );
            throw new Error(`Download media returned invalid URL: ${url}`);
          }
          return url;
        })
        .catch((error) => {
          console.error("[AndroidPlatform] downloadMedia error:", error);
          // @ts-ignore - media.fileUrl exists in MediaRef but not in type
          return media.url || media.fileUrl || "";
        });
    },

    async clearMediaCache(): Promise<void> {
      await invokeNative(bridge, "clearMediaCache", {}, 60_000);
    },

    screenshot(): Promise<string> {
      return invokeNative(bridge, "screenshot", {}, 30_000);
    },

    async reboot(): Promise<void> {
      await invokeNative(bridge, "reboot", {}, 30_000);
    },

    async setSystemVolume(percent: number): Promise<void> {
      await invokeNative(bridge, "setSystemVolume", { percent }, 30_000);
    },

    async setPower(on: boolean): Promise<void> {
      await invokeNative(bridge, "setPower", { on }, 30_000);
    },

    async applyUpdate(payload: UpdatePayload): Promise<void> {
      await invokeNative(bridge, "applyUpdate", payload);
    },

    async restartApp(): Promise<void> {
      await invokeNative(bridge, "restartApp", {}, 30_000);
    },
  };
}
