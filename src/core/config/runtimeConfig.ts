export interface RuntimeConfig {
  apiBaseUrl: string;
  deviceName?: string;
  settingsPin: string;
  heartbeatIntervalSec: number;
  contentPollIntervalSec: number;
  commandPollIntervalSec: number;
  updateCheckIntervalHours: number;
}

export function isAndroidDebug(): boolean {
  const bridge = (window as any).Android;
  if (bridge && typeof bridge.isDebugMode === "function") {
    return bridge.isDebugMode();
  }
  return (
    import.meta.env.DEV ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "10.0.2.2"
  );
}

const OVERRIDE_KEY = "signage_runtime_config";
const CONFIG_FILE = "runtime-config.json";

const defaults: RuntimeConfig = {
  apiBaseUrl: isAndroidDebug()
    ? (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4300/api")
    : "https://cms-api-production-a297.up.railway.app/api",
  settingsPin: "999999",
  heartbeatIntervalSec: 60,
  contentPollIntervalSec: 30,
  commandPollIntervalSec: 15,
  updateCheckIntervalHours: 6,
};

let current: RuntimeConfig = { ...defaults };

const HTTPS_ONLY_HOSTS =
  /\.(railway\.app|vercel\.app|render\.com|fly\.dev|onrender\.com)$/i;

function shouldForceHttps(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "127.0.0.1") return false;
  return HTTPS_ONLY_HOSTS.test(hostname);
}

function normalizeBaseUrl(url: string): string {
  let trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;

  // Tự động sửa lỗi thiếu // sau protocol (ví dụ http:10.0.2.2 -> http://10.0.2.2)
  if (/^(https?):([^\/])/i.test(trimmed)) {
    trimmed = trimmed.replace(/^(https?):([^\/])/i, "$1://$2");
  }

  // Auto-redirect localhost or 127.0.0.1 to 10.0.2.2 when running on Android emulator WebView
  const hasAndroidBridge = typeof (window as any).Android !== "undefined";
  if (hasAndroidBridge) {
    if (trimmed.includes("://localhost")) {
      trimmed = trimmed.replace("://localhost", "://10.0.2.2");
    } else if (trimmed.includes("://127.0.0.1")) {
      trimmed = trimmed.replace("://127.0.0.1", "://10.0.2.2");
    }
  }

  try {
    const parsed = new URL(
      trimmed.includes("://") ? trimmed : `https://${trimmed}`,
    );
    if (parsed.protocol === "http:" && shouldForceHttps(parsed.hostname)) {
      parsed.protocol = "https:";
      trimmed = parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    //! URL chưa hợp lệ — giữ nguyên để validate ở bước gọi API
  }

  if (/\/api$/i.test(trimmed)) return trimmed;
  return `${trimmed}/api`;
}

export function isSameApiBaseUrl(a: string, b: string): boolean {
  return normalizeBaseUrl(a) === normalizeBaseUrl(b);
}

function sanitize(partial: Partial<RuntimeConfig>): Partial<RuntimeConfig> {
  const clean: Partial<RuntimeConfig> = {};

  if (typeof partial.apiBaseUrl === "string" && partial.apiBaseUrl.trim()) {
    clean.apiBaseUrl = normalizeBaseUrl(partial.apiBaseUrl);
  }
  if (typeof partial.deviceName === "string") {
    clean.deviceName = partial.deviceName.trim() || undefined;
  }
  if (typeof partial.settingsPin === "string" && partial.settingsPin.trim()) {
    clean.settingsPin = partial.settingsPin.trim();
  }

  const numericKeys = [
    "heartbeatIntervalSec",
    "contentPollIntervalSec",
    "commandPollIntervalSec",
    "updateCheckIntervalHours",
  ] as const;

  for (const key of numericKeys) {
    const value = partial[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      clean[key] = value;
    }
  }

  return clean;
}

function readOverride(): Partial<RuntimeConfig> {
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

async function readConfigFile(): Promise<Partial<RuntimeConfig>> {
  try {
    const url = new URL(CONFIG_FILE, document.baseURI).toString();
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return {};
    return sanitize(await response.json());
  } catch {
    //! Không có file cấu hình là bình thường: rơi về giá trị build-time
    return {};
  }
}

export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  const fromFile = await readConfigFile();
  const override = readOverride();

  // Khi đang ở debug/dev (dựa trên cấu hình build APK debug/release)
  // và override trỏ tới server production, ta tự động bỏ qua override đó
  // để ưu tiên API local cấu hình trong .env.
  if (isAndroidDebug()) {
    if (
      override.apiBaseUrl &&
      override.apiBaseUrl.includes("cms-api-production-a297.up.railway.app")
    ) {
      delete override.apiBaseUrl;
      clearRuntimeConfigOverride();
    }
  }

  current = {
    ...defaults,
    apiBaseUrl: normalizeBaseUrl(defaults.apiBaseUrl),
    ...fromFile,
    ...override,
  };
  return current;
}

export function getRuntimeConfig(): RuntimeConfig {
  return current;
}

export function getApiBaseUrl(): string {
  return current.apiBaseUrl;
}

export function saveRuntimeConfigOverride(partial: Partial<RuntimeConfig>) {
  const merged = { ...readOverride(), ...sanitize(partial) };
  localStorage.setItem(OVERRIDE_KEY, JSON.stringify(merged));
  current = { ...current, ...merged };
}

export function clearRuntimeConfigOverride() {
  localStorage.removeItem(OVERRIDE_KEY);
}
