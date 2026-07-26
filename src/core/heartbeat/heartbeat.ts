import { apiClient } from "../../api/client";

interface HeartbeatPayload {
  cpuUsage?: number;
  ramUsage?: number;
  storageFreeMb?: number;
  temperature?: number;
  appVersion: string;
  networkType?: "WIFI" | "ETHERNET" | "4G";
}

async function collectDeviceMetrics(): Promise<HeartbeatPayload> {
  // TODO: thay bằng API thật của từng platform (Tizen system info API,
  return {
    appVersion: import.meta.env.VITE_APP_VERSION ?? "1.0.0",
    networkType: navigator.onLine ? "WIFI" : undefined,
  };
}

export function startHeartbeatLoop(
  deviceId: string,
  intervalMs = 60_000,
): () => void {
  const send = async () => {
    try {
      const payload = await collectDeviceMetrics();
      await apiClient.post(`/devices/${deviceId}/heartbeat`, payload);
    } catch (err) {
      console.error("[heartbeat] Gửi heartbeat thất bại:", err);
    }
  };

  send();
  const timer = setInterval(send, intervalMs);
  return () => clearInterval(timer);
}
