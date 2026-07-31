import type {
  CachedMedia,
  MediaRef,
  NativeDeviceInfo,
  NativeMetrics,
  NativePlatform,
  UpdatePayload,
} from "../types";
import {
  clearAndroidMediaBlobs,
  hydrateAndroidMediaUrl,
  revokeAndroidMediaBlob,
} from "./blobHydrate";
import { invokeNative, parseJsonSafely, type AndroidBridge } from "./bridge";

function emptyToUndefined(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function isDevInternalUrl(urlString: string): boolean {
  if (!urlString) return true;
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "10.0.2.2" ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

async function toPlayableUrl(
  mediaId: string,
  diskUrl: string,
): Promise<string> {
  if (isDevInternalUrl(diskUrl)) {
    throw new Error(`URL nội bộ không hợp lệ: ${diskUrl}`);
  }
  try {
    return await hydrateAndroidMediaUrl(mediaId, diskUrl);
  } catch (err) {
    console.warn(
      `[AndroidPlatform] Blob hydrate thất bại cho ${mediaId}, dùng URL disk:`,
      err,
    );
    return diskUrl;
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

        if (!result?.url) return null;
        if (isDevInternalUrl(result.url)) {
          console.warn(
            `[AndroidPlatform] Cache URL dev nội bộ: ${result.url}, bỏ qua entry`,
          );
          return null;
        }

        const playable = await toPlayableUrl(media.id, result.url);
        return {
          url: playable,
          checksumMatches: result.checksumMatches,
        };
      } catch (error) {
        console.error("[AndroidPlatform] lookupMedia error:", error);
        return null;
      }
    },

    async downloadMedia(media: MediaRef): Promise<string> {
      const diskUrl = await invokeNative(bridge, "downloadMedia", media);
      if (isDevInternalUrl(diskUrl)) {
        throw new Error(`Download media returned invalid URL: ${diskUrl}`);
      }
      return toPlayableUrl(media.id, diskUrl);
    },

    async clearMediaCache(): Promise<void> {
      clearAndroidMediaBlobs();
      await invokeNative(bridge, "clearMediaCache", {}, 60_000);
    },

    async invalidateMedia(mediaId: string): Promise<void> {
      revokeAndroidMediaBlob(mediaId);
      try {
        await invokeNative(bridge, "invalidateMedia", { id: mediaId }, 30_000);
      } catch (error) {
        console.warn("[AndroidPlatform] invalidateMedia native:", error);
      }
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
