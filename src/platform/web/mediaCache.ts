import { openDB, type IDBPDatabase } from "idb";
import type { MediaRef } from "../types";

const DB_NAME = "signage-media-cache";
const STORE_NAME = "media-files";
const DEFAULT_MAX_BYTES = 512 * 1024 * 1024;

interface CachedMediaRecord {
  mediaId: string;
  checksum: string;
  blob: Blob;
  cachedAt: number;
  lastAccessedAt: number;
  size: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 2, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "mediaId" });
        }
        void oldVersion;
      },
    });
  }
  return dbPromise;
}

const objectUrls = new Map<string, { url: string; checksum: string }>();

function toObjectUrl(mediaId: string, checksum: string, blob: Blob): string {
  const existing = objectUrls.get(mediaId);
  if (existing && existing.checksum === checksum) return existing.url;

  if (existing) URL.revokeObjectURL(existing.url);

  const url = URL.createObjectURL(blob);
  objectUrls.set(mediaId, { url, checksum });
  return url;
}

async function evictIfNeeded(db: IDBPDatabase, needed: number) {
  const all = (await db.getAll(STORE_NAME)) as CachedMediaRecord[];
  let total = all.reduce((s, r) => s + (r.size || r.blob?.size || 0), 0);
  if (total + needed <= DEFAULT_MAX_BYTES) return;

  all.sort(
    (a, b) =>
      (a.lastAccessedAt || a.cachedAt || 0) -
      (b.lastAccessedAt || b.cachedAt || 0),
  );

  for (const record of all) {
    if (total + needed <= DEFAULT_MAX_BYTES) break;
    await db.delete(STORE_NAME, record.mediaId);
    const existing = objectUrls.get(record.mediaId);
    if (existing) {
      URL.revokeObjectURL(existing.url);
      objectUrls.delete(record.mediaId);
    }
    total -= record.size || record.blob?.size || 0;
  }
}

export async function lookupCachedMedia(media: MediaRef) {
  const db = await getDb();
  const record = (await db.get(STORE_NAME, media.id)) as
    | CachedMediaRecord
    | undefined;
  if (!record?.blob) return null;

  record.lastAccessedAt = Date.now();
  await db.put(STORE_NAME, record);

  const expected = (media.checksum || "").trim();
  const stored = (record.checksum || "").trim();
  const checksumMatches =
    !expected || !stored || stored.toLowerCase() === expected.toLowerCase();

  return {
    url: toObjectUrl(record.mediaId, record.checksum, record.blob),
    checksumMatches,
  };
}

export async function downloadAndCacheMedia(media: MediaRef): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(media.url);
      if (!response.ok) {
        throw new Error(`Tải media thất bại: HTTP ${response.status}`);
      }
      const blob = await response.blob();
      if (blob.size <= 0) {
        throw new Error("File tải về rỗng");
      }

      const etag = response.headers.get("etag")?.replaceAll('"', "") ?? "";
      const storedChecksum = (media.checksum || "").trim()
        ? media.checksum
        : etag
          ? `etag:${etag}`
          : `size:${blob.size}`;

      const db = await getDb();
      await evictIfNeeded(db, blob.size);
      await db.put(STORE_NAME, {
        mediaId: media.id,
        checksum: storedChecksum,
        blob,
        cachedAt: Date.now(),
        lastAccessedAt: Date.now(),
        size: blob.size,
      } satisfies CachedMediaRecord);

      return toObjectUrl(media.id, storedChecksum, blob);
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function invalidateCachedMedia(mediaId: string): Promise<void> {
  const existing = objectUrls.get(mediaId);
  if (existing) {
    URL.revokeObjectURL(existing.url);
    objectUrls.delete(mediaId);
  }
  const db = await getDb();
  await db.delete(STORE_NAME, mediaId);
}

export async function clearCachedMedia(): Promise<void> {
  for (const { url } of objectUrls.values()) URL.revokeObjectURL(url);
  objectUrls.clear();

  const db = await getDb();
  await db.clear(STORE_NAME);
}
