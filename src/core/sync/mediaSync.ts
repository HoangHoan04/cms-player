import type { MediaRef } from "../../platform";
import { getPlatform } from "../../platform";
import type { Media } from "../../types/domain";
import { postReliable } from "../offline/outbox";

import { ESyncStatus } from "../../types/enums";

function reportSyncStatus(
  mediaId: string,
  status: ESyncStatus,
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

const inFlight = new Map<string, Promise<string>>();

function isInternalLocalUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "10.0.2.2" ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.protocol === "appassets:"
    );
  } catch {
    return urlString.startsWith("appassets://");
  }
}

async function syncMedia(media: Media): Promise<string> {
  const platform = getPlatform();
  const ref = toMediaRef(media);

  const cached = await platform.lookupMedia(ref);
  if (cached?.checksumMatches) {
    if (isInternalLocalUrl(cached.url)) {
      console.warn(
        `[mediaSync] Cache trả về URL nội bộ không hợp lệ: ${cached.url}, bỏ qua cache`,
      );
      await platform.clearMediaCache();
    } else {
      return cached.url;
    }
  }

  await reportSyncStatus(media.id, ESyncStatus.DOWNLOADING);

  try {
    const url = await platform.downloadMedia(ref);
    if (isInternalLocalUrl(url)) {
      console.error(
        `[mediaSync] Platform trả về URL nội bộ không hợp lệ: ${url}`,
      );
      console.warn(
        `[mediaSync] Fallback to original fileUrl: ${media.fileUrl}`,
      );
      return media.fileUrl;
    }

    await reportSyncStatus(media.id, ESyncStatus.SYNCED, {
      localChecksum: media.checksum,
    });
    return url;
  } catch (err) {
    const errorDetail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: `[Player Sync Error] ${errorDetail} - URL: ${media.fileUrl}`,
    });

    console.warn(
      `[mediaSync] Download failed for ${media.id}: ${errorDetail}, using original fileUrl: ${media.fileUrl}`,
    );
    return media.fileUrl;
  }
}

type SyncListener = (count: number) => void;
const listeners = new Set<SyncListener>();

export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(inFlight.size);
  return () => {
    listeners.delete(listener);
  };
}

function notifySyncState() {
  const count = inFlight.size;
  listeners.forEach((l) => l(count));
}

export function ensureMediaSynced(media: Media): Promise<string> {
  const existing = inFlight.get(media.id);
  if (existing) return existing;

  const task = syncMedia(media).finally(() => {
    inFlight.delete(media.id);
    notifySyncState();
  });
  inFlight.set(media.id, task);
  notifySyncState();
  return task;
}

export async function preloadPlaylistMedia(mediaList: Media[]): Promise<void> {
  await Promise.allSettled(mediaList.map((media) => ensureMediaSynced(media)));
}

export async function clearMediaCache(): Promise<void> {
  inFlight.clear();
  await getPlatform().clearMediaCache();
}

export function isValidMediaUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;

    const hostname = url.hostname;
    return (
      hostname !== "10.0.2.2" &&
      hostname !== "localhost" &&
      hostname !== "127.0.0.1" &&
      hostname !== "appassets.androidplatform.net"
    );
  } catch {
    return (
      (urlString.startsWith("http://") || urlString.startsWith("https://")) &&
      !urlString.startsWith("appassets://")
    );
  }
}

export function getBestMediaUrl(media: Media): string {
  return media.fileUrl || "";
}
