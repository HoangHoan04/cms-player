import { apiClient } from "../../api/client";
import { getOsType } from "../platform/osType";
import type { DeviceCredentials } from "../../types/domain";

const STORAGE_KEY = "signage_device_credentials";

export function getStoredCredentials(): DeviceCredentials | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function storeCredentials(creds: DeviceCredentials) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
}

export function clearStoredCredentials() {
  localStorage.removeItem(STORAGE_KEY);
}

export async function requestPairingCode(): Promise<{
  code: string;
  expiresAt: string;
}> {
  const deviceHintCode = crypto.randomUUID();
  const osType = await getOsType();
  const { data } = await apiClient.post("/player/device/pairing/request", {
    deviceHintCode,
    ...(osType ? { osType } : {}),
  });
  return data.data || data;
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

export async function ensureDevicePaired(
  onShowCode: (code: string) => void,
): Promise<DeviceCredentials> {
  const existing = getStoredCredentials();
  if (existing) return existing;

  const { code } = await requestPairingCode();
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

export async function refreshDeviceToken(): Promise<DeviceCredentials> {
  const current = getStoredCredentials();
  if (!current?.refreshToken) throw new Error("Chưa có credentials để refresh");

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
