import { API_ENDPOINTS } from "../../services";
import { getPlatform } from "../../platform";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import { getCurrentLayoutInfo } from "../content/currentLayout";
import { postReliable } from "../offline/outbox";
import { collectDeviceProfile } from "../platform/runtimeDeviceInfo";
import { formatApiError } from "../util/formatApiError";

/**
 * Thời gian tối đa (ms) mà một heartbeat được phép tồn tại trong outbox
 * mà không gửi được lên server. Sau 5 phút, heartbeat cũ sẽ bị drop.
 *
 * Lý do: heartbeat cũ không có giá trị — server cần trạng thái hiện tại,
 * không phải trạng thái thiết bị từ 5 phút trước.
 */
const HEARTBEAT_MAX_AGE_MS = 5 * 60_000;

/**
 * Khởi động vòng lặp gửi heartbeat định kỳ lên server.
 *
 * Mỗi heartbeat bao gồm:
 * - Thông tin phần cứng và phần mềm của thiết bị (CPU, RAM, OS, app version)
 * - Trạng thái mạng (WIFI nếu online)
 * - Thông tin nội dung đang phát (layout, playlist hiện tại)
 *
 * Heartbeat được gửi qua `postReliable` (outbox-backed) để đảm bảo không mất
 * dữ liệu khi mạng tạm thời gián đoạn. Tuy nhiên với TTL 5 phút, heartbeat cũ
 * sẽ tự động bị xóa khỏi outbox nếu không gửi được đúng hạn.
 *
 * `dedupeKey: "heartbeat"` đảm bảo outbox chỉ giữ 1 heartbeat pending tại một thời điểm —
 * heartbeat mới sẽ thay thế cái cũ chưa gửi được.
 *
 * @param intervalMs - Khoảng thời gian giữa các heartbeat (ms).
 *   Mặc định lấy từ `runtimeConfig.heartbeatIntervalSec`.
 * @returns Hàm cleanup để dừng vòng lặp heartbeat
 */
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
        API_ENDPOINTS.DEVICE.HEARTBEAT(deviceId),
        {
          appVersion: getPlatform().getAppVersion(),
          networkType: navigator.onLine ? "WIFI" : undefined,
          ...profile,
        },
        { dedupeKey: "heartbeat", maxAgeMs: HEARTBEAT_MAX_AGE_MS },
      );
    } catch (err) {
      console.error(
        "[heartbeat] Gửi heartbeat thất bại:",
        formatApiError(err, "heartbeat"),
      );
    }
  };

  void send();
  const timer = setInterval(() => void send(), period);
  return () => clearInterval(timer);
}
