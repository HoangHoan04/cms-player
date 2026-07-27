import { apiClient } from "../../api/client";
import { getStoredCredentials } from "../auth/deviceAuth";
import type { ResolvedContent } from "../../types/domain";

export async function resolveCurrentContent(): Promise<ResolvedContent> {
  const creds = getStoredCredentials();
  if (!creds?.deviceId) throw new Error("Chưa có deviceId");
  const { data } = await apiClient.get<any>(
    `/player/device/${creds.deviceId}/resolve-content`,
  );
  return data.data || data;
}

export function startContentResolverLoop(
  onContentChanged: (content: ResolvedContent) => void,
  intervalMs = 30_000,
): () => void {
  let lastSignature = "";

  const tick = async () => {
    try {
      const content = await resolveCurrentContent();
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
