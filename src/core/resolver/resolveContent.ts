import { apiClient } from "../../api/client";
import type { ResolvedContent } from "../../types/domain";

export async function resolveCurrentContent(
  deviceId: string,
): Promise<ResolvedContent> {
  const { data } = await apiClient.get<ResolvedContent>(
    `/devices/${deviceId}/resolve-content`,
  );
  return data;
}

export function startContentResolverLoop(
  deviceId: string,
  onContentChanged: (content: ResolvedContent) => void,
  intervalMs = 30_000,
): () => void {
  let lastSignature = "";

  const tick = async () => {
    try {
      const content = await resolveCurrentContent(deviceId);
      const signature = JSON.stringify({
        type: content.type,
        id: content.playlist?.id ?? content.emergency?.id ?? null,
      });

      if (signature !== lastSignature) {
        lastSignature = signature;
        onContentChanged(content);
      }
    } catch (err) {
      console.error("[resolver] Lỗi resolve nội dung:", err);
    }
  };

  tick();
  const timer = setInterval(tick, intervalMs);

  return () => clearInterval(timer);
}
