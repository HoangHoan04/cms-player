export type ForceSyncHandler = () => Promise<void> | void;

let handler: ForceSyncHandler | null = null;

/**
 * Đăng ký hàm xử lý đồng bộ cưỡng bức (force sync).
 * Được kích hoạt khi nhận lệnh từ server (ví dụ: lệnh SYNC_NOW) hoặc người dùng yêu cầu đồng bộ tức thì.
 *
 * @param fn Hàm callback thực thi đồng bộ
 * @returns Hàm hủy đăng ký (unsubscribe)
 */
export function registerForceSyncHandler(fn: ForceSyncHandler): () => void {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

/**
 * Phát tín hiệu và thực hiện đồng bộ nội dung ngay lập tức:
 * 1. Bắn custom event "cms:force-sync" trên window cho các listener cục bộ.
 * 2. Gọi trực tiếp handler đồng bộ đã được đăng ký trước đó.
 */
export async function requestForceSync(): Promise<void> {
  window.dispatchEvent(new CustomEvent("cms:force-sync"));

  if (!handler) {
    console.warn("[sync] Chưa sẵn sàng đồng bộ, bỏ qua yêu cầu");
    return;
  }
  await handler();
}
