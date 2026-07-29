import { getStoredCredentials } from "../auth/deviceAuth";
import { postReliable } from "../offline/outbox";

import { EPopStatus } from "../../types/enums";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function reportProofOfPlay(
  mediaId: string,
  playedAt: Date,
  durationServed: number,
  status: EPopStatus = EPopStatus.SUCCESS,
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
