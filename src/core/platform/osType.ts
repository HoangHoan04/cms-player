import { getPlatform } from "../../platform";

export function detectOsTypeFromUserAgent(): string | undefined {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return "ANDROID";
  if (ua.includes("tizen")) return "TIZEN";
  if (ua.includes("web0s") || ua.includes("webos")) return "WEB_OS";
  if (ua.includes("cros")) return "CHROME_OS";
  if (ua.includes("windows")) return "WINDOWS";
  if (ua.includes("linux")) return "LINUX";
  if (ua.includes("mac os x")) return "LINUX";

  const platform = (
    navigator as Navigator & { userAgentData?: { platform?: string } }
  ).userAgentData?.platform?.toLowerCase();
  if (platform?.includes("android")) return "ANDROID";
  if (platform?.includes("chrome os")) return "CHROME_OS";
  if (platform?.includes("windows")) return "WINDOWS";
  if (platform?.includes("macos") || platform?.includes("linux")) return "LINUX";

  return undefined;
}

/** Vỏ native biết chính xác hệ điều hành, chuỗi user agent chỉ là phương án dự phòng. */
export async function getOsType(): Promise<string | undefined> {
  try {
    const info = await getPlatform().getDeviceInfo();
    if (info.osType) return info.osType;
  } catch {
    // Bridge native lỗi thì vẫn đoán được từ user agent
  }
  return detectOsTypeFromUserAgent();
}
