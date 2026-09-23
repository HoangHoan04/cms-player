export type SyncFailReason =
  | "DOWNLOAD_FAILED"
  | "LOCAL_READ_ERROR"
  | "DECODE_ERROR"
  | "SKIPPED_OFFLINE"
  | "INVALID_URL";

export interface SyncOptions {
  priority?: number;
}
