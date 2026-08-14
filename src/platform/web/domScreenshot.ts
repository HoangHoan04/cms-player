export async function captureScreenshotFromDom(): Promise<string> {
  const sourceW = window.innerWidth;
  const sourceH = window.innerHeight;
  const maxEdge = 1280;
  const scale = Math.min(1, maxEdge / Math.max(sourceW, sourceH));
  const width = Math.max(1, Math.round(sourceW * scale));
  const height = Math.max(1, Math.round(sourceH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không thể tạo canvas để chụp màn hình");

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);

  Array.from(document.querySelectorAll("video, img, canvas")).forEach(
    (node) => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      try {
        if (node instanceof HTMLVideoElement && node.readyState >= 2) {
          ctx.drawImage(
            node,
            rect.x * scale,
            rect.y * scale,
            rect.width * scale,
            rect.height * scale,
          );
        } else if (node instanceof HTMLImageElement && node.complete) {
          ctx.drawImage(
            node,
            rect.x * scale,
            rect.y * scale,
            rect.width * scale,
            rect.height * scale,
          );
        } else if (node instanceof HTMLCanvasElement) {
          ctx.drawImage(
            node,
            rect.x * scale,
            rect.y * scale,
            rect.width * scale,
            rect.height * scale,
          );
        }
      } catch {
        //! Media cross-origin làm canvas bị "tainted", bỏ qua node đó
      }
    },
  );

  return canvas.toDataURL("image/jpeg", 0.6);
}
