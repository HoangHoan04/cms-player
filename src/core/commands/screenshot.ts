import { apiClient } from "../../api/client";

export async function captureScreenshot(): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không thể tạo canvas");

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const nodes = document.querySelectorAll("video, img, canvas");
  nodes.forEach((node) => {
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    try {
      if (node instanceof HTMLVideoElement && node.readyState >= 2) {
        ctx.drawImage(node, rect.x, rect.y, rect.width, rect.height);
      } else if (node instanceof HTMLImageElement && node.complete) {
        ctx.drawImage(node, rect.x, rect.y, rect.width, rect.height);
      } else if (node instanceof HTMLCanvasElement) {
        ctx.drawImage(node, rect.x, rect.y, rect.width, rect.height);
      }
    } catch {
      // Cross-origin media may block drawImage
    }
  });

  return canvas.toDataURL("image/png");
}

export async function uploadScreenshot(
  imageBase64: string,
  commandId?: string,
): Promise<void> {
  await apiClient.post("/player/device/screenshots", {
    imageBase64,
    ...(commandId ? { commandId } : {}),
  });
}
