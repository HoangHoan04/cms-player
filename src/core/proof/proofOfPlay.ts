import { apiClient } from "../../api/client";
import { getStoredCredentials } from "../auth/deviceAuth";

export async function reportProofOfPlay(
  mediaId: string,
  playedAt: Date,
  durationServed: number,
  status: "SUCCESS" | "INTERRUPTED" | "SKIPPED" = "SUCCESS",
  playlistId?: string,
) {
  const creds = getStoredCredentials();
  if (!creds?.deviceId) return;

  try {
    await apiClient.post("/player/device/proof-of-play", {
      mediaId,
      playlistId,
      playedAt: playedAt.toISOString(),
      durationServed,
      status,
    });
  } catch (err) {
    console.warn("[proof-of-play] Không gửi được báo cáo:", err);
  }
}
