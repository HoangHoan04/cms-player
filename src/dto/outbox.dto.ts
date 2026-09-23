export interface OutboxEntry {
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
