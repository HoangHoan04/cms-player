import { readNativeDeviceInfoAsync } from "./nativeBridge";

const DEVICE_ID_KEY = "signage_device_id";

interface NavigatorUAData {
  brands?: Array<{ brand: string; version: string }>;
  platform?: string;
  getHighEntropyValues?: (
    hints: string[],
  ) => Promise<Record<string, string | undefined>>;
}

interface ParsedUserAgent {
  manufacturer?: string;
  brand?: string;
  model?: string;
  osVersion?: string;
  osSdk?: string;
}

function parseAndroidUserAgent(ua: string): ParsedUserAgent {
  const androidMatch = ua.match(/Android\s+([\d.]+)/i);
  const osVersion = androidMatch?.[1];

  const modelMatch =
    ua.match(/;\s*([^;)]+)\s+Build\//i) ||
    ua.match(/Android[^;]*;\s*([^)]+)\)/i);
  let model = modelMatch?.[1]?.trim();
  if (model === "Linux" || model === "Mobile") model = undefined;

  let manufacturer: string | undefined;
  let brand: string | undefined;

  if (model) {
    if (/^SM-|Samsung/i.test(model)) {
      manufacturer = "Samsung";
      brand = "Samsung";
    } else if (/^Pixel/i.test(model)) {
      manufacturer = "Google";
      brand = "Google";
    } else if (/^Redmi|^Mi |Xiaomi/i.test(model)) {
      manufacturer = "Xiaomi";
      brand = "Xiaomi";
    } else if (/^HUAWEI|^HONOR/i.test(model)) {
      manufacturer = "Huawei";
      brand = "Huawei";
    }
  }

  const sdk = osVersion ? androidVersionToSdk(osVersion) : undefined;

  return {
    manufacturer,
    brand,
    model,
    osVersion: osVersion ? `Android ${osVersion}` : undefined,
    osSdk: sdk,
  };
}

function androidVersionToSdk(version: string): string | undefined {
  const major = parseInt(version.split(".")[0], 10);
  const map: Record<number, string> = {
    15: "35",
    14: "34",
    13: "33",
    12: "31",
    11: "30",
    10: "29",
    9: "28",
    8: "26",
    7: "24",
  };
  return map[major];
}

function parseUserAgent(ua: string): ParsedUserAgent {
  const lower = ua.toLowerCase();

  if (lower.includes("android")) {
    return parseAndroidUserAgent(ua);
  }

  if (lower.includes("tizen")) {
    const ver = ua.match(/Tizen\s+([\d.]+)/i)?.[1];
    return {
      manufacturer: "Samsung",
      brand: "Samsung",
      osVersion: ver ? `Tizen ${ver}` : "Tizen",
      model: "Tizen TV",
    };
  }

  if (lower.includes("web0s") || lower.includes("webos")) {
    return {
      manufacturer: "LG",
      brand: "LG",
      osVersion: "webOS",
      model: "webOS TV",
    };
  }

  if (lower.includes("windows")) {
    const ver = ua.match(/Windows NT ([\d.]+)/i)?.[1];
    return {
      manufacturer: "Microsoft",
      brand: "Microsoft",
      osVersion: ver ? `Windows NT ${ver}` : "Windows",
      model: navigator.platform || "PC",
    };
  }

  if (lower.includes("cros")) {
    return {
      manufacturer: "Google",
      brand: "Google",
      osVersion: "Chrome OS",
      model: "Chromebook",
    };
  }

  if (lower.includes("mac os x")) {
    const ver = ua.match(/Mac OS X ([\d_]+)/i)?.[1]?.replace(/_/g, ".");
    return {
      manufacturer: "Apple",
      brand: "Apple",
      osVersion: ver ? `macOS ${ver}` : "macOS",
      model: navigator.platform || "Mac",
    };
  }

  if (lower.includes("linux")) {
    return {
      osVersion: "Linux",
      model: navigator.platform || "Linux",
    };
  }

  return { model: navigator.platform || undefined };
}

async function readClientHints(): Promise<ParsedUserAgent> {
  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData })
    .userAgentData;
  if (!uaData?.getHighEntropyValues) return {};

  try {
    const values = await uaData.getHighEntropyValues([
      "platform",
      "platformVersion",
      "model",
      "fullVersionList",
    ]);

    return {
      brand: uaData.brands?.[0]?.brand,
      model: values.model || undefined,
      osVersion:
        values.platform && values.platformVersion
          ? `${values.platform} ${values.platformVersion}`
          : values.platform,
    };
  } catch {
    return {};
  }
}

function getStableDeviceId(): string {
  const stored = localStorage.getItem(DEVICE_ID_KEY);
  if (stored) return stored;

  const generated = crypto.randomUUID();
  localStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}

function formatPseudoMacFromDeviceId(deviceId: string): string {
  const hex = deviceId.replace(/-/g, "").slice(0, 12).toUpperCase();
  return hex.match(/.{2}/g)?.join(":") || hex;
}

function inferScreenType(width: number, height: number, isMobile: boolean): string {
  if (isMobile) return "MOBILE";
  const maxSide = Math.max(width, height);
  if (maxSide >= 1920) return "DIGITAL_SIGNAGE";
  if (maxSide >= 1280) return "DISPLAY";
  return "TABLET";
}

function buildScreenName(
  model?: string,
  brand?: string,
  width?: number,
  height?: number,
): string {
  const deviceLabel = [brand, model].filter(Boolean).join(" ");
  const resolution =
    width && height ? `${width}x${height}` : undefined;

  if (deviceLabel && resolution) return `${deviceLabel} (${resolution})`;
  if (deviceLabel) return deviceLabel;
  if (resolution) return `Display ${resolution}`;
  return window.location.hostname || "CMS Player";
}

function estimateRamUsagePercent(): number | undefined {
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  if (!mem?.usedJSHeapSize || !mem?.jsHeapSizeLimit) return undefined;
  return Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100);
}

export interface DeviceProfilePayload {
  screenName?: string;
  macAddress?: string;
  language?: string;
  screenWidth?: number;
  screenHeight?: number;
  screenResolution?: string;
  orientation?: string;
  storageTotalMb?: number;
  storageFreeMb?: number;
  osVersion?: string;
  osSdk?: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  timezone?: string;
  screenType?: string;
  isMobile?: boolean;
  customId?: string;
  currentLayoutId?: string;
  currentLayoutName?: string;
  cpuUsage?: number;
  ramUsage?: number;
}

export async function collectDeviceProfile(
  layoutInfo?: { id?: string; name?: string } | null,
): Promise<DeviceProfilePayload> {
  const screenWidth = window.screen.width * (window.devicePixelRatio || 1);
  const screenHeight = window.screen.height * (window.devicePixelRatio || 1);
  const orientation =
    screenWidth >= screenHeight ? "LANDSCAPE" : "PORTRAIT";

  const ua = navigator.userAgent;
  const isMobile =
    /Mobi|Android/i.test(ua) &&
    Math.min(window.screen.width, window.screen.height) < 768;

  const [nativeInfo, clientHints, storage] = await Promise.all([
    readNativeDeviceInfoAsync(),
    readClientHints(),
    collectStorageEstimate(),
  ]);

  const parsedUa = parseUserAgent(ua);
  const deviceId = getStableDeviceId();

  const manufacturer =
    nativeInfo?.manufacturer || parsedUa.manufacturer || clientHints.brand;
  const brand = nativeInfo?.brand || parsedUa.brand || clientHints.brand;
  const model =
    nativeInfo?.model || parsedUa.model || clientHints.model;
  const osVersion =
    nativeInfo?.osVersion || parsedUa.osVersion || clientHints.osVersion;
  const osSdk = nativeInfo?.osSdk || parsedUa.osSdk;

  const macAddress =
    nativeInfo?.macAddress || formatPseudoMacFromDeviceId(deviceId);

  const screenName =
    nativeInfo?.screenName ||
    buildScreenName(model, brand, screenWidth, screenHeight);

  const ramUsage = estimateRamUsagePercent();

  return {
    screenName,
    macAddress,
    language: navigator.language?.split("-")[0],
    screenWidth: Math.round(screenWidth),
    screenHeight: Math.round(screenHeight),
    screenResolution: `${Math.round(screenWidth)}x${Math.round(screenHeight)}`,
    orientation,
    osVersion,
    osSdk,
    manufacturer,
    brand,
    model,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screenType: inferScreenType(screenWidth, screenHeight, isMobile),
    isMobile,
    customId: deviceId,
    currentLayoutId: layoutInfo?.id,
    currentLayoutName: layoutInfo?.name,
    cpuUsage: navigator.hardwareConcurrency,
    ramUsage,
    ...storage,
  };
}

export async function collectStorageEstimate(): Promise<{
  storageTotalMb?: number;
  storageFreeMb?: number;
}> {
  if (!("storage" in navigator) || !(navigator as Navigator & { storage?: { estimate: () => Promise<{ quota?: number; usage?: number }> } }).storage?.estimate) {
    return {};
  }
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

export { getOsType } from "./osType";
