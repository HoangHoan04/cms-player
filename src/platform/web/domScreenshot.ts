/**
 * Ảnh chụp dựng lại từ DOM. Không lấy được nội dung iframe (media HTML5) và có
 * thể bị chặn với media cross-origin — vỏ native dùng API chụp màn hình thật.
 */
export async function captureScreenshotFromDom(): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không thể tạo canvas để chụp màn hình");

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  document.querySelectorAll("video, img, canvas").forEach((node) => {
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
      // Media cross-origin làm canvas bị "tainted", bỏ qua node đó
    }
  });

  return canvas.toDataURL("image/png");
}
