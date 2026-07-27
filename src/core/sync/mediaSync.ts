import { openDB, type IDBPDatabase } from "idb";
import { apiClient } from "../../api/client";
import type { Media } from "../../types/domain";

const DB_NAME = "signage-media-cache";
const STORE_NAME = "media-files";

interface CachedMedia {
  mediaId: string;
  checksum: string;
  blob: Blob;
  cachedAt: number;
}

let dbInstance: IDBPDatabase | null = null;

async function getDb(): Promise<IDBPDatabase> {
  if (dbInstance) return dbInstance;
  dbInstance = await openDB(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore(STORE_NAME, { keyPath: "mediaId" });
    },
  });
  return dbInstance;
}

async function getCachedMedia(
  mediaId: string,
): Promise<CachedMedia | undefined> {
  const db = await getDb();
  return db.get(STORE_NAME, mediaId);
}

async function saveCachedMedia(entry: CachedMedia): Promise<void> {
  const db = await getDb();
  await db.put(STORE_NAME, entry);
}

async function reportSyncStatus(
  mediaId: string,
  status: "DOWNLOADING" | "SYNCED" | "FAILED",
  failedReason?: string,
): Promise<void> {
  try {
    await apiClient.post("/player/device/content-sync/report", {
      mediaId,
      status,
      failedReason,
    });
  } catch {
    console.warn(
      "[sync] Không báo cáo được sync status lên server (có thể đang offline)",
    );
  }
}

export async function ensureMediaSynced(media: Media): Promise<string> {
  const cached = await getCachedMedia(media.id);

  if (cached && cached.checksum === media.checksum) {
    return URL.createObjectURL(cached.blob);
  }

  await reportSyncStatus(media.id, "DOWNLOADING");
  try {
    const response = await fetch(media.fileUrl);
    if (!response.ok)
      throw new Error(`Tải media thất bại: HTTP ${response.status}`);
    const blob = await response.blob();

    await saveCachedMedia({
      mediaId: media.id,
      checksum: media.checksum,
      blob,
      cachedAt: Date.now(),
    });

    await reportSyncStatus(media.id, "SYNCED");
    return URL.createObjectURL(blob);
  } catch (err) {
    await reportSyncStatus(media.id, "FAILED", (err as Error).message);
    if (cached) return URL.createObjectURL(cached.blob);
    throw err;
  }
}

export async function preloadPlaylistMedia(mediaList: Media[]): Promise<void> {
  await Promise.allSettled(mediaList.map((m) => ensureMediaSynced(m)));
}
