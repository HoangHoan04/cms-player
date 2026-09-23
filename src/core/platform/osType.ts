import { getPlatform } from "../../platform";
import { EOsType } from "../../types/enums";

/**
 * Tự động nhận diện hệ điều hành của thiết bị dựa trên chuỗi User Agent hoặc Client Hints.
 * Nhận diện được: Android, Tizen (Samsung TV), webOS (LG TV), Chrome OS, Windows, Linux/macOS.
 *
 * @returns Loại hệ điều hành enum EOsType hoặc undefined nếu không xác định được
 */
export function detectOsTypeFromUserAgent(): EOsType | undefined {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return EOsType.ANDROID;
  if (ua.includes("tizen")) return EOsType.TIZEN;
  if (ua.includes("web0s") || ua.includes("webos")) return EOsType.WEB_OS;
  if (ua.includes("cros")) return EOsType.CHROME_OS;
  if (ua.includes("windows")) return EOsType.WINDOWS;
  if (ua.includes("linux")) return EOsType.LINUX;
  if (ua.includes("mac os x")) return EOsType.LINUX;

  const platform = (
    navigator as Navigator & { userAgentData?: { platform?: string } }
  ).userAgentData?.platform?.toLowerCase();
  if (platform?.includes("android")) return EOsType.ANDROID;
  if (platform?.includes("chrome os")) return EOsType.CHROME_OS;
  if (platform?.includes("windows")) return EOsType.WINDOWS;
  if (platform?.includes("macos") || platform?.includes("linux"))
    return EOsType.LINUX;

  return undefined;
}

/**
 * Lấy hệ điều hành của thiết bị:
 * Ưu tiên lấy từ native bridge của platform (Android / Electron),
 * nếu native bridge không hỗ trợ hoặc lỗi thì tự động fallback sang phân tích User Agent.
 *
 * @returns Loại hệ điều hành enum EOsType
 */
export async function getOsType(): Promise<EOsType | undefined> {
  try {
    const info = await getPlatform().getDeviceInfo();
    if (info.osType) return info.osType as EOsType;
  } catch {
    //! Bridge native lỗi thì vẫn đoán được từ user agent
  }
  return detectOsTypeFromUserAgent();
}
