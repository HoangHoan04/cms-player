import { apiClient } from "../../api/client";

export async function uploadScreenshot(
  imageBase64: string,
  commandId?: string,
): Promise<void> {
  // Ảnh chụp là dữ liệu tức thời, offline thì bỏ luôn chứ không xếp hàng gửi bù
  await apiClient.post("/player/device/screenshots", {
    imageBase64,
    ...(commandId ? { commandId } : {}),
  });
}
