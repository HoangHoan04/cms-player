export interface RuntimeConfig {
  apiBaseUrl: string;
  /** Nhãn hiển thị ở màn hình cấu hình, giúp kỹ thuật viên nhận diện máy. */
  deviceLabel?: string;
  settingsPin: string;
  heartbeatIntervalSec: number;
  contentPollIntervalSec: number;
  commandPollIntervalSec: number;
  updateCheckIntervalHours: number;
}

const OVERRIDE_KEY = "signage_runtime_config";
const CONFIG_FILE = "runtime-config.json";

const defaults: RuntimeConfig = {
  apiBaseUrl:
    import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4300/api",
  settingsPin: "000000",
  heartbeatIntervalSec: 60,
  contentPollIntervalSec: 30,
  commandPollIntervalSec: 15,
  updateCheckIntervalHours: 6,
};

let current: RuntimeConfig = { ...defaults };

/** Host production thường chỉ HTTPS; HTTP bị 301 làm axios đổi POST thành GET → 404. */
const HTTPS_ONLY_HOSTS =
  /\.(railway\.app|vercel\.app|render\.com|fly\.dev|onrender\.com)$/i;

function shouldForceHttps(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "127.0.0.1") return false;
  return HTTPS_ONLY_HOSTS.test(hostname);
}

function normalizeBaseUrl(url: string): string {
  let trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;

  try {
    const parsed = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === "http:" && shouldForceHttps(parsed.hostname)) {
      parsed.protocol = "https:";
      trimmed = parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    // URL chưa hợp lệ — giữ nguyên để validate ở bước gọi API
  }

  // NestJS global prefix là /api — người cấu hình hay quên hậu tố này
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
  if (typeof partial.deviceLabel === "string") {
    clean.deviceLabel = partial.deviceLabel.trim() || undefined;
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
    // Không có file cấu hình là bình thường: rơi về giá trị build-time
    return {};
  }
}

/**
 * Thứ tự ưu tiên: cấu hình nhập tại máy > file runtime-config.json > biến build.
 * Nhờ vậy một bản cài đặt duy nhất dùng được cho nhiều server khác nhau.
 */
export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  const fromFile = await readConfigFile();
  current = {
    ...defaults,
    apiBaseUrl: normalizeBaseUrl(defaults.apiBaseUrl),
    ...fromFile,
    ...readOverride(),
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
