import axios from "axios";
import { apiClient } from "../../api/client";
import type { DeviceCredentials } from "../../types/domain";
import { getApiBaseUrl } from "../config/runtimeConfig";
import { getOsType } from "../platform/osType";
import { formatApiError } from "../util/formatApiError";
import { randomUUID } from "../util/randomId";

const STORAGE_KEY = "signage_device_credentials";

let boundInstallId: string | null = null;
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

export function isLikelyJwt(token: unknown): token is string {
  return (
    typeof token === "string" &&
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
  );
}

function isValidStoredCredentials(value: unknown): value is DeviceCredentials {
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
  const payload = boundInstallId
    ? { ...creds, installId: boundInstallId }
    : creds;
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
    return formatApiError(err, "pairing");
  }
  return (err as Error).message || "Không rõ nguyên nhân";
}

const HINT_CODE_KEY = "signage_device_hint_code";

export function getOrGenerateDeviceHintCode(): string {
  let code = localStorage.getItem(HINT_CODE_KEY);
  if (!code) {
    code = randomUUID();
    localStorage.setItem(HINT_CODE_KEY, code);
  }
  return code;
}

export async function requestPairingCode(): Promise<{
  code: string;
  expiresAt: string;
  ttlSec?: number;
}> {
  const deviceHintCode = getOrGenerateDeviceHintCode();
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

import { EPairingStatus } from "../../types/enums";
export class PairingTokenConsumedError extends Error {
  constructor() {
    super("PAIRING_TOKEN_CONSUMED");
    this.name = "PairingTokenConsumedError";
  }
}

/** Thrown when a device has been paired but is waiting for admin activation. */
export class DevicePendingActivationError extends Error {
  constructor() {
    super("DEVICE_PENDING_ACTIVATION");
    this.name = "DevicePendingActivationError";
  }
}

export async function pollPairingStatus(
  pairingCode: string,
): Promise<DeviceCredentials | null> {
  const { data } = await apiClient.get(
    `/player/device/pairing/status/${pairingCode}`,
  );

  const res = data.data || data;

  if (res.status === EPairingStatus.USED) {
    if (res.credentials?.accessToken) {
      const creds: DeviceCredentials = {
        deviceId: res.deviceId,
        accessToken: res.credentials.accessToken,
        refreshToken: res.credentials.refreshToken,
        tokenExpiresAt: res.credentials.tokenExpiresAt,
      };
      storeCredentials(creds);
      return creds;
    }
    // Token đã bị consumed bởi lần poll trước (race condition).
    // Nếu localStorage đã có credentials hợp lệ → dùng luôn.
    const stored = getStoredCredentials();
    if (stored) return stored;
    // Không còn token → throw sentinel để thoát khỏi vòng poll.
    throw new PairingTokenConsumedError();
  }

  if (res.status === EPairingStatus.EXPIRED) {
    throw new Error("Mã pairing đã hết hạn, cần sinh mã mới");
  }

  return null;
}

async function tryReuseStoredCredentials(): Promise<DeviceCredentials | null> {
  const existing = getStoredCredentials();
  if (!existing?.refreshToken) {
    if (existing) clearStoredCredentials();
    return null;
  }

  try {
    return await refreshDeviceToken();
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      clearStoredCredentials();
      return null;
    }
    throw err;
  }
}

import { initDeviceSocket, disconnectDeviceSocket } from "../socket/socket";

function waitForPairingCompletion(
  code: string,
  expiresAt: string,
  ttlSec: number,
  onShowCode: (code: string, expiresAt: string, ttlSec: number) => void,
  signal?: AbortSignal,
): Promise<DeviceCredentials> {
  onShowCode(code, expiresAt, ttlSec);

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearInterval(interval);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    const onAbort = () => {
      cleanup();
      disconnectDeviceSocket();
      reject(new Error("ABORTED"));
    };

    if (signal?.aborted) {
      return onAbort();
    }
    if (signal) {
      signal.addEventListener("abort", onAbort);
    }

    const onSocketPaired = (creds: any) => {
      cleanup();
      if (creds && creds.accessToken) {
        const deviceCreds: DeviceCredentials = {
          deviceId: creds.deviceId,
          accessToken: creds.accessToken,
          refreshToken: creds.refreshToken,
          tokenExpiresAt: creds.tokenExpiresAt,
        };
        storeCredentials(deviceCreds);
        resolve(deviceCreds);
      }
    };

    // Connect socket using deviceHintCode to listen for real-time pairing success
    initDeviceSocket(
      () => {},
      async () => {},
      onSocketPaired
    );

    const interval = setInterval(async () => {
      try {
        const creds = await pollPairingStatus(code);
        if (creds) {
          cleanup();
          resolve(creds);
        }
      } catch (err) {
        cleanup();
        if (err instanceof PairingTokenConsumedError) {
          const stored = getStoredCredentials();
          if (stored) {
            resolve(stored);
          } else {
            reject(new DevicePendingActivationError());
          }
        } else {
          reject(err);
        }
      }
    }, 3000);
  });
}

export async function ensureDevicePaired(
  onShowCode: (code: string, expiresAt: string, ttlSec: number) => void,
  signal?: AbortSignal,
): Promise<DeviceCredentials> {
  const reused = await tryReuseStoredCredentials();
  if (reused) return reused;

  try {
    const { code, expiresAt, ttlSec = 300 } = await requestPairingCode();
    return await waitForPairingCompletion(code, expiresAt, ttlSec, onShowCode, signal);
  } catch (err) {
    if (err instanceof DevicePendingActivationError) {
      throw err;
    }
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
