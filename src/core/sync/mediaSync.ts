import { getPlatform } from "../../platform";
import { postReliable } from "../offline/outbox";
import type { MediaRef } from "../../platform";
import type { Media } from "../../types/domain";

type SyncStatus = "DOWNLOADING" | "SYNCED" | "FAILED";

function reportSyncStatus(
  mediaId: string,
  status: SyncStatus,
  extra: { failedReason?: string; localChecksum?: string } = {},
): Promise<boolean> {
  return postReliable(
    "/player/device/content-sync/report",
    { mediaId, status, ...extra },
    { dedupeKey: `content-sync:${mediaId}` },
  );
}

function toMediaRef(media: Media): MediaRef {
  return { id: media.id, url: media.fileUrl, checksum: media.checksum };
}

/**
 * Nhiều zone có thể cùng yêu cầu một media một lúc, và vòng preload chạy song
 * song với ZonePlayer. Gộp chung để không tải trùng cùng một file.
 */
const inFlight = new Map<string, Promise<string>>();

async function syncMedia(media: Media): Promise<string> {
  const platform = getPlatform();
  const ref = toMediaRef(media);

  const cached = await platform.lookupMedia(ref);
  if (cached?.checksumMatches) return cached.url;

  await reportSyncStatus(media.id, "DOWNLOADING");

  try {
    const url = await platform.downloadMedia(ref);
    await reportSyncStatus(media.id, "SYNCED", {
      localChecksum: media.checksum,
    });
    return url;
  } catch (err) {
    await reportSyncStatus(media.id, "FAILED", {
      failedReason: (err as Error).message,
    });

    // Phát bản cache cũ vẫn hơn để màn hình trống
    if (cached) return cached.url;
    throw err;
  }
}

export function ensureMediaSynced(media: Media): Promise<string> {
  const existing = inFlight.get(media.id);
  if (existing) return existing;

  const task = syncMedia(media).finally(() => inFlight.delete(media.id));
  inFlight.set(media.id, task);
  return task;
}

export async function preloadPlaylistMedia(mediaList: Media[]): Promise<void> {
  await Promise.allSettled(mediaList.map((media) => ensureMediaSynced(media)));
}

export async function clearMediaCache(): Promise<void> {
  inFlight.clear();
  await getPlatform().clearMediaCache();
}
