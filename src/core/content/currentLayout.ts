let currentLayout: { id?: string; name?: string } | null = null;

/**
 * Lưu trữ thông tin layout hiện tại đang được phát (id, tên layout).
 * Được gọi khi bộ giải mã nội dung (resolver) xác định có layout đang hoạt động.
 * Thông tin này sẽ được dùng gửi kèm trong báo cáo heartbeat của thiết bị lên CMS server.
 *
 * @param info Thông tin layout hoặc null khi không phát layout
 */
export function setCurrentLayoutInfo(
  info: { id?: string; name?: string } | null,
) {
  currentLayout = info;
}

/**
 * Lấy thông tin layout hiện tại đang phát trên player.
 * @returns Thông tin layout (id, name) hoặc null nếu không có
 */
export function getCurrentLayoutInfo() {
  return currentLayout;
}
