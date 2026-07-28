import { apiClient } from "../../api/client";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getCurrentLayoutInfo } from "../content/currentLayout";
import { collectDeviceProfile } from "../platform/deviceProfile";
import { getOsType } from "../platform/osType";

export function startHeartbeatLoop(intervalMs = 60_000): () => void {
  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  if (!deviceId) {
    console.error("[heartbeat] Chưa có deviceId");
    return () => {};
  }

  const send = async () => {
    try {
      const layoutInfo = getCurrentLayoutInfo();
      const profile = await collectDeviceProfile(layoutInfo);
      const osType = getOsType();

      await apiClient.post(`/player/device/${deviceId}/heartbeat`, {
        appVersion: import.meta.env.VITE_APP_VERSION ?? "1.0.0",
        networkType: navigator.onLine ? "WIFI" : undefined,
        ...(osType ? { osType } : {}),
        ...profile,
      });
    } catch (err) {
      console.error("[heartbeat] Gửi heartbeat thất bại:", err);
    }
  };

  send();
  const timer = setInterval(send, intervalMs);
  return () => clearInterval(timer);
}
