import { openDB, type IDBPDatabase } from "idb";
import type { MediaRef } from "../types";

const DB_NAME = "signage-media-cache";
const STORE_NAME = "media-files";

interface CachedMediaRecord {
  mediaId: string;
  checksum: string;
  blob: Blob;
  cachedAt: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "mediaId" });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Object URL phải được tái sử dụng theo mediaId. Tạo mới mỗi lần phát sẽ rò rỉ
 * bộ nhớ dần cho tới khi thiết bị treo — player chạy liên tục nhiều tuần.
 */
const objectUrls = new Map<string, { url: string; checksum: string }>();

function toObjectUrl(mediaId: string, checksum: string, blob: Blob): string {
  const existing = objectUrls.get(mediaId);
  if (existing && existing.checksum === checksum) return existing.url;

  if (existing) URL.revokeObjectURL(existing.url);

  const url = URL.createObjectURL(blob);
  objectUrls.set(mediaId, { url, checksum });
  return url;
}

export async function lookupCachedMedia(media: MediaRef) {
  const record = (await getDb().then((db) => db.get(STORE_NAME, media.id))) as
    | CachedMediaRecord
    | undefined;
  if (!record) return null;

  return {
    url: toObjectUrl(record.mediaId, record.checksum, record.blob),
    checksumMatches: record.checksum === media.checksum,
  };
}

export async function downloadAndCacheMedia(media: MediaRef): Promise<string> {
  const response = await fetch(media.url);
  if (!response.ok) {
    throw new Error(`Tải media thất bại: HTTP ${response.status}`);
  }
  const blob = await response.blob();

  const db = await getDb();
  await db.put(STORE_NAME, {
    mediaId: media.id,
    checksum: media.checksum,
    blob,
    cachedAt: Date.now(),
  } satisfies CachedMediaRecord);

  return toObjectUrl(media.id, media.checksum, blob);
}

export async function clearCachedMedia(): Promise<void> {
  for (const { url } of objectUrls.values()) URL.revokeObjectURL(url);
  objectUrls.clear();

  const db = await getDb();
  await db.clear(STORE_NAME);
}
