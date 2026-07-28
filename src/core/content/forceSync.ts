export type ForceSyncHandler = () => Promise<void> | void;

let handler: ForceSyncHandler | null = null;

export function registerForceSyncHandler(fn: ForceSyncHandler): () => void {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

/** Kéo lại nội dung ngay, dùng cho lệnh SYNC_NOW và sau khi xoá cache. */
export async function requestForceSync(): Promise<void> {
  window.dispatchEvent(new CustomEvent("cms:force-sync"));

  if (!handler) {
    console.warn("[sync] Chưa sẵn sàng đồng bộ, bỏ qua yêu cầu");
    return;
  }
  await handler();
}
