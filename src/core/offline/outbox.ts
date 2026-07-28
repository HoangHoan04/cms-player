import axios from "axios";
import { openDB, type IDBPDatabase } from "idb";
import { apiClient } from "../../api/client";

const DB_NAME = "signage-outbox";
const STORE_NAME = "requests";
const DEDUPE_INDEX = "by-dedupe-key";

const MAX_ATTEMPTS = 25;
const MAX_ENTRIES = 5000;

interface OutboxEntry {
  id?: number;
  url: string;
  body: unknown;
  createdAt: number;
  attempts: number;
  dedupeKey?: string;
  maxAgeMs?: number;
}

export interface PostOptions {
  dedupeKey?: string;
  maxAgeMs?: number;
  queueWhenOffline?: boolean;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex(DEDUPE_INDEX, "dedupeKey");
      },
    });
  }
  return dbPromise;
}

function isRetryable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;

  const status = error.response?.status;
  if (status == null) return true;
  if (status === 408 || status === 429) return true;
  return status >= 500;
}

async function enqueue(entry: Omit<OutboxEntry, "attempts">): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);

  if (entry.dedupeKey) {
    const stale = await store.index(DEDUPE_INDEX).getAllKeys(entry.dedupeKey);
    for (const key of stale) await store.delete(key);
  }

  await store.add({ ...entry, attempts: 0 } satisfies OutboxEntry);

  const total = await store.count();
  if (total > MAX_ENTRIES) {
    let toDrop = total - MAX_ENTRIES;
    let cursor = await store.openCursor();
    while (cursor && toDrop > 0) {
      await cursor.delete();
      toDrop -= 1;
      cursor = await cursor.continue();
    }
  }

  await tx.done;
}

export async function postReliable(
  url: string,
  body: unknown,
  options: PostOptions = {},
): Promise<boolean> {
  const { queueWhenOffline = true, dedupeKey, maxAgeMs } = options;

  try {
    await apiClient.post(url, body);
    return true;
  } catch (error) {
    if (queueWhenOffline && isRetryable(error)) {
      await enqueue({ url, body, createdAt: Date.now(), dedupeKey, maxAgeMs });
    } else if (!isRetryable(error)) {
      console.warn(`[outbox] Bỏ qua request hỏng tới ${url}:`, error);
    }
    return false;
  }
}

let flushing = false;

export async function flushOutbox(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  flushing = true;

  try {
    const db = await getDb();
    const entries = (await db.getAll(STORE_NAME)) as Required<
      Pick<OutboxEntry, "id">
    >[] &
      OutboxEntry[];

    for (const entry of entries) {
      const expired =
        entry.maxAgeMs != null && Date.now() - entry.createdAt > entry.maxAgeMs;

      if (expired || entry.attempts >= MAX_ATTEMPTS) {
        await db.delete(STORE_NAME, entry.id!);
        continue;
      }

      try {
        await apiClient.post(entry.url, entry.body);
        await db.delete(STORE_NAME, entry.id!);
      } catch (error) {
        if (!isRetryable(error)) {
          await db.delete(STORE_NAME, entry.id!);
          continue;
        }

        await db.put(STORE_NAME, { ...entry, attempts: entry.attempts + 1 });
        break;
      }
    }
  } catch (error) {
    console.warn("[outbox] Không xả được hàng đợi:", error);
  } finally {
    flushing = false;
  }
}

export async function countPendingOutbox(): Promise<number> {
  try {
    return await (await getDb()).count(STORE_NAME);
  } catch {
    return 0;
  }
}

export function startOutboxFlushLoop(intervalMs = 60_000): () => void {
  const onOnline = () => void flushOutbox();

  window.addEventListener("online", onOnline);
  void flushOutbox();
  const timer = setInterval(() => void flushOutbox(), intervalMs);

  return () => {
    window.removeEventListener("online", onOnline);
    clearInterval(timer);
  };
}
