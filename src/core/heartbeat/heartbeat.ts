import { apiClient } from "../../api/client";
import { getStoredCredentials } from "../auth/deviceAuth";

interface HeartbeatPayload {
  cpuUsage?: number;
  ramUsage?: number;
  storageFreeMb?: number;
  temperature?: number;
  appVersion: string;
  networkType?: "WIFI" | "ETHERNET" | "4G";
  ipAddress?: string;
  screenResolution?: string;
}

async function collectDeviceMetrics(): Promise<HeartbeatPayload> {
  // TODO: thay bằng API thật của từng platform (Tizen system info API, Android...)
  return {
    appVersion: import.meta.env.VITE_APP_VERSION ?? "1.0.0",
    networkType: navigator.onLine ? "WIFI" : undefined,
  };
}

export function startHeartbeatLoop(intervalMs = 60_000): () => void {
  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  if (!deviceId) {
    console.error("[heartbeat] Chưa có deviceId");
    return () => {};
  }

  const send = async () => {
    try {
      const payload = await collectDeviceMetrics();
      await apiClient.post(`/player/device/${deviceId}/heartbeat`, payload);
    } catch (err) {
      console.error("[heartbeat] Gửi heartbeat thất bại:", err);
    }
  };

  send();
  const timer = setInterval(send, intervalMs);
  return () => clearInterval(timer);
}
