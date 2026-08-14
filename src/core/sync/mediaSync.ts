import type { MediaRef } from "../../platform";
import { getPlatform } from "../../platform";
import type { Media } from "../../types/domain";
import { EFileType, ESyncStatus } from "../../types/enums";
import { postReliable } from "../offline/outbox";

export type SyncFailReason =
  | "DOWNLOAD_FAILED"
  | "LOCAL_READ_ERROR"
  | "DECODE_ERROR"
  | "SKIPPED_OFFLINE"
  | "INVALID_URL";

export interface SyncOptions {
  priority?: number;
}

const MAX_CONCURRENT_DOWNLOADS = 2;

type QueuedTask = {
  priority: number;
  run: () => Promise<void>;
};

const downloadQueue: QueuedTask[] = [];
let downloadRunning = 0;

function pumpDownloads() {
  while (downloadRunning < MAX_CONCURRENT_DOWNLOADS && downloadQueue.length) {
    downloadQueue.sort((a, b) => a.priority - b.priority);
    const task = downloadQueue.shift();
    if (!task) break;
    downloadRunning += 1;
    void task.run().finally(() => {
      downloadRunning -= 1;
      pumpDownloads();
    });
  }
}

function scheduleDownload<T>(priority: number, fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    downloadQueue.push({
      priority,
      run: async () => {
        try {
          resolve(await fn());
        } catch (err) {
          reject(err);
        }
      },
    });
    pumpDownloads();
  });
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** i));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

function reportSyncStatus(
  mediaId: string,
  status: ESyncStatus,
  extra: {
    failedReason?: string;
    localChecksum?: string;
  } = {},
): Promise<boolean> {
  return postReliable(
    "/player/device/content-sync/report",
    { mediaId, status, ...extra },
    { dedupeKey: `content-sync:${mediaId}` },
  );
}

function toMediaRef(media: Media): MediaRef {
  return {
    id: media.id,
    url: media.fileUrl,
    checksum: media.checksum || "",
  };
}

const inFlight = new Map<string, Promise<string>>();

export function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine !== false;
}

export function isHlsMediaUrl(urlString: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(urlString || "");
}

export function isStreamLike(media: Media): boolean {
  return media.fileType === EFileType.STREAM || isHlsMediaUrl(media.fileUrl);
}

export function isDevInternalUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "10.0.2.2" ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

export function isAndroidCachedMediaUrl(urlString: string): boolean {
  if (!urlString) return false;
  if (
    urlString.startsWith("content://") &&
    urlString.includes(".mediacache/")
  ) {
    return true;
  }
  try {
    const url = new URL(urlString);
    return (
      url.hostname === "appassets.androidplatform.net" &&
      url.pathname.startsWith("/cms-media/")
    );
  } catch {
    return (
      urlString.startsWith(
        "https://appassets.androidplatform.net/cms-media/",
      ) || urlString.startsWith("appassets://")
    );
  }
}

export function isElectronCachedMediaUrl(urlString: string): boolean {
  return (
    !!urlString &&
    (urlString.startsWith("cms-media://") ||
      urlString.startsWith("appassets://"))
  );
}

export function isLocalCachedMediaUrl(urlString: string): boolean {
  return (
    isAndroidCachedMediaUrl(urlString) ||
    isElectronCachedMediaUrl(urlString) ||
    urlString.startsWith("blob:")
  );
}

export function isDeviceLocalPlayableUrl(urlString: string): boolean {
  return isLocalCachedMediaUrl(urlString);
}

export function isValidRemoteMediaUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (isDevInternalUrl(urlString)) return false;
    if (url.hostname === "appassets.androidplatform.net") return false;
    return true;
  } catch {
    return false;
  }
}

export function isValidMediaUrl(urlString: string): boolean {
  return isValidRemoteMediaUrl(urlString);
}

export function getBestMediaUrl(media: Media): string {
  return media.fileUrl || "";
}

async function syncMedia(media: Media, priority: number): Promise<string> {
  const platform = getPlatform();
  const ref = toMediaRef(media);

  if (isStreamLike(media) && isValidRemoteMediaUrl(media.fileUrl)) {
    return media.fileUrl;
  }

  const cached = await platform.lookupMedia(ref);
  if (cached?.url && (cached.checksumMatches || !ref.checksum)) {
    if (isDevInternalUrl(cached.url)) {
      console.warn(
        `[mediaSync] Cache trả về URL dev nội bộ: ${cached.url}, bỏ qua entry`,
      );
    } else if (
      isLocalCachedMediaUrl(cached.url) ||
      isValidRemoteMediaUrl(cached.url)
    ) {
      return cached.url;
    }
  }

  if (!isOnline()) {
    if (cached?.url && isLocalCachedMediaUrl(cached.url)) {
      return cached.url;
    }
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: "SKIPPED_OFFLINE",
    });
    throw new Error(`SKIPPED_OFFLINE: không có bản local cho ${media.id}`);
  }

  if (!isValidRemoteMediaUrl(media.fileUrl)) {
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: `INVALID_URL: ${media.fileUrl}`,
    });
    throw new Error(`INVALID_URL: ${media.fileUrl}`);
  }

  await reportSyncStatus(media.id, ESyncStatus.DOWNLOADING);

  try {
    const url = await scheduleDownload(priority, () =>
      withRetry(() => platform.downloadMedia(ref)),
    );

    if (isDevInternalUrl(url)) {
      console.error(`[mediaSync] Platform trả về URL dev nội bộ: ${url}`);
      if (isOnline() && isValidRemoteMediaUrl(media.fileUrl)) {
        return media.fileUrl;
      }
      throw new Error(`INVALID_URL after download: ${url}`);
    }

    await reportSyncStatus(media.id, ESyncStatus.SYNCED, {
      localChecksum: media.checksum || undefined,
    });
    return url;
  } catch (err) {
    const errorDetail =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: `DOWNLOAD_FAILED: ${errorDetail}`,
    });

    if (isOnline() && isValidRemoteMediaUrl(media.fileUrl)) {
      console.warn(
        `[mediaSync] Download failed for ${media.id}: ${errorDetail}, using remote fileUrl and caching in background`,
      );
      void scheduleDownload(priority + 8, () =>
        withRetry(() => platform.downloadMedia(ref)).catch((bgErr) => {
          console.warn(
            `[mediaSync] Background cache still failing for ${media.id}:`,
            bgErr,
          );
          return "";
        }),
      );
      return media.fileUrl;
    }

    throw err instanceof Error ? err : new Error(errorDetail);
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

export function ensureMediaSynced(
  media: Media,
  options: SyncOptions = {},
): Promise<string> {
  const existing = inFlight.get(media.id);
  if (existing) return existing;

  const task = syncMedia(media, options.priority ?? 5).finally(() => {
    inFlight.delete(media.id);
    notifySyncState();
  });
  inFlight.set(media.id, task);
  notifySyncState();
  return task;
}

export async function prefetchPlaylistMedia(mediaList: Media[]): Promise<void> {
  const unique = new Map<string, Media>();
  for (const media of mediaList) {
    if (media?.id) unique.set(media.id, media);
  }
  await Promise.allSettled(
    [...unique.values()].map((media) => ensureMediaSynced(media, { priority: 4 })),
  );
}

export async function preloadPlaylistMedia(mediaList: Media[]): Promise<void> {
  if (!mediaList.length) return;

  const unique: Media[] = [];
  const seen = new Set<string>();
  for (const media of mediaList) {
    if (!media?.id || seen.has(media.id)) continue;
    seen.add(media.id);
    unique.push(media);
  }

  const priority = unique.slice(0, 3);
  const rest = unique.slice(3);

  await Promise.allSettled(
    priority.map((media, i) => ensureMediaSynced(media, { priority: i })),
  );
  if (rest.length) {
    void Promise.allSettled(
      rest.map((media) => ensureMediaSynced(media, { priority: 6 })),
    );
  }
}

export async function clearMediaCache(): Promise<void> {
  inFlight.clear();
  notifySyncState();
  await getPlatform().clearMediaCache();
}

export async function invalidateCachedMedia(mediaId: string): Promise<void> {
  inFlight.delete(mediaId);
  notifySyncState();
  const platform = getPlatform();
  if (platform.invalidateMedia) {
    await platform.invalidateMedia(mediaId);
  }
}
