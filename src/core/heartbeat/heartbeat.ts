import { getPlatform } from "../../platform";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import { getCurrentLayoutInfo } from "../content/currentLayout";
import { postReliable } from "../offline/outbox";
import { collectDeviceProfile } from "../platform/runtimeDeviceInfo";

/**
 * Heartbeat cũ gửi bù sau nhiều giờ chỉ làm nhiễu lịch sử giám sát, nên hàng đợi
 * chỉ giữ bản mới nhất và bỏ luôn nếu đã quá hạn này.
 */
const HEARTBEAT_MAX_AGE_MS = 5 * 60_000;

export function startHeartbeatLoop(intervalMs?: number): () => void {
  const creds = getStoredCredentials();
  const deviceId = creds?.deviceId;
  if (!deviceId) {
    console.error("[heartbeat] Chưa có deviceId");
    return () => {};
  }

  const period = intervalMs ?? getRuntimeConfig().heartbeatIntervalSec * 1000;

  const send = async () => {
    try {
      const profile = await collectDeviceProfile(getCurrentLayoutInfo());

      await postReliable(
        `/player/device/${deviceId}/heartbeat`,
        {
          appVersion: getPlatform().getAppVersion(),
          networkType: navigator.onLine ? "WIFI" : undefined,
          ...profile,
        },
        { dedupeKey: "heartbeat", maxAgeMs: HEARTBEAT_MAX_AGE_MS },
      );
    } catch (err) {
      console.error("[heartbeat] Gửi heartbeat thất bại:", err);
    }
  };

  void send();
  const timer = setInterval(() => void send(), period);
  return () => clearInterval(timer);
}
