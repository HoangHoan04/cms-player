import { createAndroidPlatform } from "./android";
import { createElectronPlatform } from "./electron";
import type { NativePlatform } from "./types";
import { webPlatform } from "./web";

let resolved: NativePlatform | null = null;

function detect(): NativePlatform {
  if (window.cmsNative?.kind === "electron") {
    return createElectronPlatform(window.cmsNative);
  }

  const android = window.Android;
  if (android && typeof android === "object") {
    const hasAnyMethod = Object.values(android).some(
      (value) => typeof value === "function",
    );
    if (hasAnyMethod) return createAndroidPlatform(android);
  }

  return webPlatform;
}

export function getPlatform(): NativePlatform {
  if (!resolved) resolved = detect();
  return resolved;
}

export function isNativePlatform(): boolean {
  return getPlatform().kind !== "web";
}

export * from "./types";
