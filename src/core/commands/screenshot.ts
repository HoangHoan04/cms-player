import { deviceService } from "../../services";

/**
 * Tải ảnh chụp màn hình player lên hệ thống CMS:
 * Sử dụng khi quản trị viên từ xa yêu cầu xem trực tiếp màn hình hiển thị (lệnh SCREENSHOT).
 *
 * @param imageBase64 Chuỗi ảnh định dạng base64 (data:image/jpeg;base64,... hoặc raw base64)
 * @param commandId ID của lệnh điều khiển tương ứng để server cập nhật trạng thái lệnh
 */
export async function uploadScreenshot(
  imageBase64: string,
  commandId?: string,
): Promise<void> {
  await deviceService.uploadScreenshot(imageBase64, commandId);
}
