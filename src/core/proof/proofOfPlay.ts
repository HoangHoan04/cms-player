import { getStoredCredentials } from "../auth/deviceAuth";
import { postReliable } from "../offline/outbox";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Proof of play dùng để đối soát với khách hàng quảng cáo nên không được mất
 * khi rớt mạng. Bản ghi tự mang `playedAt` nên gửi bù sau vẫn đúng thời điểm.
 */
export async function reportProofOfPlay(
  mediaId: string,
  playedAt: Date,
  durationServed: number,
  status: "SUCCESS" | "INTERRUPTED" | "SKIPPED" = "SUCCESS",
  playlistId?: string,
) {
  const creds = getStoredCredentials();
  if (!creds?.deviceId) return;

  await postReliable(
    "/player/device/proof-of-play",
    {
      mediaId,
      playlistId,
      playedAt: playedAt.toISOString(),
      durationServed,
      status,
    },
    { maxAgeMs: SEVEN_DAYS_MS },
  );
}
