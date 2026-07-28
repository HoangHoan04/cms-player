import axios from "axios";
import { apiClient } from "../../api/client";
import { getApiBaseUrl } from "../config/runtimeConfig";
import { getOsType } from "../platform/osType";
import { randomUUID } from "../util/randomId";
import type { DeviceCredentials } from "../../types/domain";

const STORAGE_KEY = "signage_device_credentials";

/** ID cài đặt trên máy hiện tại (Electron) — credentials phải khớp mới được dùng. */
let boundInstallId: string | null = null;

/** Gọi trước mọi request API: gắn/ghi credentials theo từng máy cài. */
export function bindInstallIdentity(installId: string | undefined): void {
  if (!installId) return;
  boundInstallId = installId;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidStoredCredentials(parsed)) {
      clearStoredCredentials();
      return;
    }
    if (!parsed.installId) {
      storeCredentials({ ...parsed, installId });
      return;
    }
    if (parsed.installId !== installId) {
      console.warn(
        "[auth] Phát hiện credentials của máy khác — xóa và yêu cầu ghép nối lại",
      );
      clearStoredCredentials();
    }
  } catch {
    clearStoredCredentials();
  }
}

export function getBoundInstallId(): string | null {
  return boundInstallId;
}

/** JWT hợp lệ có dạng header.payload.signature — tránh gửi rác lên server. */
export function isLikelyJwt(token: unknown): token is string {
  return (
    typeof token === "string" &&
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
  );
}

function isValidStoredCredentials(
  value: unknown,
): value is DeviceCredentials {
  if (!value || typeof value !== "object") return false;
  const creds = value as DeviceCredentials;
  return (
    typeof creds.deviceId === "string" &&
    creds.deviceId.length > 0 &&
    isLikelyJwt(creds.accessToken) &&
    isLikelyJwt(creds.refreshToken)
  );
}

export function getStoredCredentials(): DeviceCredentials | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidStoredCredentials(parsed)) {
      clearStoredCredentials();
      return null;
    }
    if (
      boundInstallId &&
      parsed.installId &&
      parsed.installId !== boundInstallId
    ) {
      clearStoredCredentials();
      return null;
    }
    return parsed;
  } catch {
    clearStoredCredentials();
    return null;
  }
}

export function storeCredentials(creds: DeviceCredentials) {
  const payload = boundInstallId ? { ...creds, installId: boundInstallId } : creds;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function clearStoredCredentials() {
  localStorage.removeItem(STORAGE_KEY);
}

function formatPairingError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.code === "ERR_NETWORK" || !err.response) {
      return `Không kết nối được server tại ${getApiBaseUrl()}. Kiểm tra địa chỉ API, mạng và HTTPS.`;
    }
    const body = err.response.data as { message?: string | string[] } | undefined;
    const msg = body?.message;
    const text = Array.isArray(msg)
      ? msg.join(", ")
      : typeof msg === "string"
        ? msg
        : "";

    if (
      err.response.status === 404 &&
      /cannot get/i.test(text) &&
      getApiBaseUrl().startsWith("http://")
    ) {
      return `Server ${getApiBaseUrl()} từ chối HTTP (Railway cần HTTPS). Mở cấu hình Ctrl+Alt+Shift+S và dùng https://...`;
    }

    if (text) return text;
    return `Lỗi ${err.response.status}: ${err.message}`;
  }
  return (err as Error).message || "Không rõ nguyên nhân";
}

export async function requestPairingCode(): Promise<{
  code: string;
  expiresAt: string;
}> {
  const deviceHintCode = randomUUID();
  const osType = await getOsType();
  const { data } = await apiClient.post("/player/device/pairing/request", {
    deviceHintCode,
    ...(osType ? { osType } : {}),
  });
  const payload = data.data || data;
  if (!payload?.code) {
    throw new Error("Server không trả về mã ghép nối");
  }
  return payload;
}

export async function pollPairingStatus(
  pairingCode: string,
): Promise<DeviceCredentials | null> {
  const { data } = await apiClient.get(
    `/player/device/pairing/${pairingCode}/status`,
  );

  const res = data.data || data;

  if (res.status === "USED" && res.credentials?.accessToken) {
    const creds: DeviceCredentials = {
      deviceId: res.deviceId,
      accessToken: res.credentials.accessToken,
      refreshToken: res.credentials.refreshToken,
      tokenExpiresAt: res.credentials.tokenExpiresAt,
    };
    storeCredentials(creds);
    return creds;
  }

  if (res.status === "EXPIRED") {
    throw new Error("Mã pairing đã hết hạn, cần sinh mã mới");
  }

  return null;
}

/** Token cũ có thể còn trong localStorage dù server đã đổi — thử refresh trước khi bỏ qua màn ghép nối. */
async function tryReuseStoredCredentials(): Promise<DeviceCredentials | null> {
  const existing = getStoredCredentials();
  if (!existing?.refreshToken) {
    if (existing) clearStoredCredentials();
    return null;
  }

  try {
    return await refreshDeviceToken();
  } catch {
    clearStoredCredentials();
    return null;
  }
}

function waitForPairingCompletion(
  code: string,
  onShowCode: (code: string) => void,
): Promise<DeviceCredentials> {
  onShowCode(code);

  return new Promise((resolve, reject) => {
    const interval = setInterval(async () => {
      try {
        const creds = await pollPairingStatus(code);
        if (creds) {
          clearInterval(interval);
          resolve(creds);
        }
      } catch (err) {
        clearInterval(interval);
        reject(err);
      }
    }, 3000);
  });
}

export async function ensureDevicePaired(
  onShowCode: (code: string) => void,
): Promise<DeviceCredentials> {
  const reused = await tryReuseStoredCredentials();
  if (reused) return reused;

  try {
    const { code } = await requestPairingCode();
    return await waitForPairingCompletion(code, onShowCode);
  } catch (err) {
    throw new Error(formatPairingError(err));
  }
}

export async function refreshDeviceToken(): Promise<DeviceCredentials> {
  const current = getStoredCredentials();
  if (!current?.refreshToken || !isLikelyJwt(current.refreshToken)) {
    clearStoredCredentials();
    throw new Error("Chưa có credentials hợp lệ để refresh");
  }

  const { data } = await apiClient.post("/player/device/token/refresh", {
    refreshToken: current.refreshToken,
  });

  const res = data.data || data;
  const updated: DeviceCredentials = {
    ...current,
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    tokenExpiresAt: res.tokenExpiresAt,
  };
  storeCredentials(updated);
  return updated;
}
