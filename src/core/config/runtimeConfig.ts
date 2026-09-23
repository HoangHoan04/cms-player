import type { RuntimeConfig } from "../../dto";
export type { RuntimeConfig };

/**
 * Kiểm tra xem app đang chạy ở chế độ debug trên Android không.
 *
 * Ưu tiên hỏi Android bridge trước (nếu có).
 * Fallback: kiểm tra Vite DEV mode hoặc hostname là localhost/emulator.
 * Dùng để quyết định API base URL mặc định (emulator 10.0.2.2 thay vì production).
 *
 * @returns `true` nếu đang ở chế độ debug
 */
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

/** Key lưu config override của người dùng trong localStorage */
const OVERRIDE_KEY = "signage_runtime_config";
/** Tên file cấu hình static được load từ public/ của app */
const CONFIG_FILE = "runtime-config.json";

/**
 * Cấu hình mặc định (build-time defaults).
 * Các giá trị này có thể bị ghi đè bởi `runtime-config.json` hoặc localStorage.
 *
 * - `apiBaseUrl`: Dùng biến môi trường DEV, hoặc URL production trên Railway
 * - `settingsPin`: Mã PIN truy cập màn hình cài đặt (default: 999999)
 * - `heartbeatIntervalSec`: Tần suất gửi heartbeat (60 giây)
 * - `contentPollIntervalSec`: Tần suất check nội dung mới (3 phút)
 * - `commandPollIntervalSec`: Tần suất poll lệnh từ server (45 giây)
 * - `updateCheckIntervalHours`: Tần suất kiểm tra bản cập nhật (6 giờ)
 */
const defaults: RuntimeConfig = {
  apiBaseUrl: isAndroidDebug()
    ? (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4300/api")
    : "https://cms-api-production-a297.up.railway.app/api",
  settingsPin: "999999",
  heartbeatIntervalSec: 60,
  contentPollIntervalSec: 180,
  commandPollIntervalSec: 45,
  updateCheckIntervalHours: 6,
};

/** Config đang được sử dụng trong phiên hiện tại (singleton, có thể bị ghi đè) */
let current: RuntimeConfig = { ...defaults };

/** Regex các hostname cần bắt buộc dùng HTTPS (các cloud platform phổ biến) */
const HTTPS_ONLY_HOSTS =
  /\.(railway\.app|vercel\.app|render\.com|fly\.dev|onrender\.com)$/i;

/**
 * Kiểm tra hostname có cần bắt buộc dùng HTTPS không.
 * localhost và 127.0.0.1 được miễn để hỗ trợ dev local.
 *
 * @param hostname - Hostname cần kiểm tra
 */
function shouldForceHttps(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "127.0.0.1") return false;
  return HTTPS_ONLY_HOSTS.test(hostname);
}

/**
 * Chuẩn hóa URL base của API:
 * 1. Trim và loại bỏ dấu `/` thừa cuối URL
 * 2. Sửa `http://` thiếu `//` (VD: `http:example.com` → `http://example.com`)
 * 3. Trên Android: chuyển `localhost`/`127.0.0.1` → `10.0.2.2` (địa chỉ host machine trong emulator)
 * 4. Tự động nâng cấp HTTP → HTTPS cho các cloud platform
 * 5. Đảm bảo URL kết thúc bằng `/api`
 *
 * @param url - URL gốc cần chuẩn hóa
 * @returns URL đã chuẩn hóa
 */
function normalizeBaseUrl(url: string): string {
  let trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;
  if (/^(https?):([^\\/])/i.test(trimmed)) {
    trimmed = trimmed.replace(/^(https?):([^\\/])/i, "$1://$2");
  }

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

/**
 * So sánh hai URL API có trỏ về cùng một endpoint không.
 * Chuẩn hóa cả hai URL trước khi so sánh để tránh sai lệch do format khác nhau.
 *
 * @param a - URL thứ nhất
 * @param b - URL thứ hai
 * @returns `true` nếu hai URL tương đương sau chuẩn hóa
 */
export function isSameApiBaseUrl(a: string, b: string): boolean {
  return normalizeBaseUrl(a) === normalizeBaseUrl(b);
}

/**
 * Làm sạch và validate partial config trước khi áp dụng.
 * Lọc bỏ các giá trị không hợp lệ (chuỗi rỗng, số âm, NaN...).
 * Chuẩn hóa `apiBaseUrl` bằng `normalizeBaseUrl`.
 *
 * @param partial - Config cần làm sạch
 * @returns Config đã được validate
 */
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

/**
 * Đọc config override do người dùng lưu trong localStorage (từ màn hình Settings).
 * Tự động sanitize để loại bỏ giá trị không hợp lệ.
 *
 * @returns Partial config từ localStorage, hoặc object rỗng nếu không có
 */
function readOverride(): Partial<RuntimeConfig> {
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

/**
 * Đọc file cấu hình tĩnh `runtime-config.json` từ thư mục public của app.
 *
 * File này được đặt bởi admin hệ thống khi triển khai (không phải build-time).
 * Cho phép thay đổi API URL, interval, PIN... mà không cần rebuild app.
 * Không có file là bình thường — app sẽ dùng giá trị mặc định.
 *
 * @returns Partial config từ file, hoặc object rỗng nếu file không tồn tại
 */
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

/**
 * Load và merge toàn bộ cấu hình runtime theo thứ tự ưu tiên:
 *   **defaults** (build-time) < **runtime-config.json** (deployment) < **localStorage** (user override)
 *
 * Xử lý edge case: Nếu đang ở chế độ Android debug mà localStorage lưu URL production
 * (từ lần trước khi production override bị nhầm) → tự động xóa để dev không bị kẹt.
 *
 * Gọi hàm này một lần khi app khởi động.
 *
 * @returns Config runtime đã merge và sanitize, sẵn sàng sử dụng
 */
export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  const fromFile = await readConfigFile();
  const override = readOverride();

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

/**
 * Trả về config runtime hiện tại (synchronous).
 * Chỉ gọi sau khi `loadRuntimeConfig()` đã hoàn thành.
 *
 * @returns Bản sao config đang dùng trong phiên hiện tại
 */
export function getRuntimeConfig(): RuntimeConfig {
  return current;
}

/**
 * Trả về API base URL đang được sử dụng.
 * Shorthand của `getRuntimeConfig().apiBaseUrl`.
 */
export function getApiBaseUrl(): string {
  return current.apiBaseUrl;
}

/**
 * Lưu partial config override vào localStorage và áp dụng ngay vào phiên hiện tại.
 * Merge với override hiện có thay vì ghi đè hoàn toàn.
 *
 * Dùng từ màn hình Settings khi người dùng thay đổi API URL, PIN, v.v.
 *
 * @param partial - Các field cần cập nhật (không cần truyền đầy đủ)
 */
export function saveRuntimeConfigOverride(partial: Partial<RuntimeConfig>) {
  const merged = { ...readOverride(), ...sanitize(partial) };
  localStorage.setItem(OVERRIDE_KEY, JSON.stringify(merged));
  current = { ...current, ...merged };
}

/**
 * Xóa toàn bộ config override khỏi localStorage.
 * App sẽ dùng lại giá trị từ `runtime-config.json` hoặc defaults sau lần reload tiếp theo.
 */
export function clearRuntimeConfigOverride() {
  localStorage.removeItem(OVERRIDE_KEY);
}
