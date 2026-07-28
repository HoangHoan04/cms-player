import { apiClient } from "../../api/client";

export async function uploadScreenshot(
  imageBase64: string,
  commandId?: string,
): Promise<void> {
  await apiClient.post("/player/device/screenshots", {
    imageBase64,
    ...(commandId ? { commandId } : {}),
  });
}
