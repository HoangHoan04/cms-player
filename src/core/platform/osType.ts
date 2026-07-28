import { readNativeDeviceInfo } from "./nativeBridge";

export function getOsType(): string | undefined {
  const native = readNativeDeviceInfo();
  if (native?.osType) return native.osType;

  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return "ANDROID";
  if (ua.includes("tizen")) return "TIZEN";
  if (ua.includes("web0s") || ua.includes("webos")) return "WEB_OS";
  if (ua.includes("cros")) return "CHROME_OS";
  if (ua.includes("windows")) return "WINDOWS";
  if (ua.includes("linux")) return "LINUX";
  if (ua.includes("mac os x")) return "LINUX";

  const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform?.toLowerCase();
  if (platform?.includes("android")) return "ANDROID";
  if (platform?.includes("chrome os")) return "CHROME_OS";
  if (platform?.includes("windows")) return "WINDOWS";
  if (platform?.includes("macos") || platform?.includes("linux")) return "LINUX";

  return undefined;
}
