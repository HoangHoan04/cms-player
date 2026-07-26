import axios from "axios";
import type { DeviceCredentials } from "../../types/domain";

const STORAGE_KEY = "signage_device_credentials";

export function getStoredCredentials(): DeviceCredentials | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

function storeCredentials(creds: DeviceCredentials) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
}

export async function requestPairingCode(
  baseUrl: string,
): Promise<{ code: string; expiresAt: string }> {
  const deviceHintCode = crypto.randomUUID();
  const { data } = await axios.post(`${baseUrl}/device-pairing-codes`, {
    deviceHintCode,
  });
  return data;
}

export async function pollPairingStatus(
  baseUrl: string,
  pairingCode: string,
): Promise<DeviceCredentials | null> {
  const { data } = await axios.get(
    `${baseUrl}/device-pairing-codes/${pairingCode}/status`,
  );

  if (data.status === "USED" && data.credentials) {
    const creds: DeviceCredentials = {
      deviceId: data.deviceId,
      accessToken: data.credentials.accessToken,
      refreshToken: data.credentials.refreshToken,
      tokenExpiresAt: data.credentials.tokenExpiresAt,
    };
    storeCredentials(creds);
    return creds;
  }

  if (data.status === "EXPIRED") {
    throw new Error("Mã pairing đã hết hạn, cần sinh mã mới");
  }

  return null;
}

export async function ensureDevicePaired(
  baseUrl: string,
  onShowCode: (code: string) => void,
): Promise<DeviceCredentials> {
  const existing = getStoredCredentials();
  if (existing) return existing;

  const { code } = await requestPairingCode(baseUrl);
  onShowCode(code);

  return new Promise((resolve, reject) => {
    const interval = setInterval(async () => {
      try {
        const creds = await pollPairingStatus(baseUrl, code);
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

export async function refreshDeviceToken(
  baseUrl: string,
): Promise<DeviceCredentials> {
  const current = getStoredCredentials();
  if (!current) throw new Error("Chưa có credentials để refresh");

  const { data } = await axios.post(`${baseUrl}/device-auth/refresh`, {
    refreshToken: current.refreshToken,
  });

  const updated: DeviceCredentials = { ...current, ...data };
  storeCredentials(updated);
  return updated;
}
