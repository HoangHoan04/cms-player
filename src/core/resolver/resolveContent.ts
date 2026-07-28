import { apiClient } from "../../api/client";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import type { ResolvedContent } from "../../types/domain";

export async function resolveCurrentContent(): Promise<ResolvedContent> {
  const creds = getStoredCredentials();
  if (!creds?.deviceId) throw new Error("Chưa có deviceId");

  const { data } = await apiClient.get<{ data?: ResolvedContent }>(
    `/player/device/${creds.deviceId}/resolve-content`,
  );
  return (data.data ?? data) as ResolvedContent;
}

export interface ContentResolverLoop {
  stop: () => void;
  /** Kéo nội dung ngay, bỏ qua so sánh với lần trước để tải lại toàn bộ media. */
  refresh: () => Promise<void>;
}

export function startContentResolverLoop(
  onContentChanged: (content: ResolvedContent) => void | Promise<void>,
  intervalMs?: number,
  onError?: (err: Error) => void,
): ContentResolverLoop {
  const period = intervalMs ?? getRuntimeConfig().contentPollIntervalSec * 1000;

  let lastSignature = "";
  let running = false;

  const tick = async (force = false) => {
    // Một lượt có thể kéo dài vì phải tải media, không để chồng lượt lên nhau
    if (running) return;
    running = true;

    try {
      const content = await resolveCurrentContent();
      const signature = JSON.stringify({
        type: content.type,
        id: content.playlist?.id ?? content.emergency?.id ?? null,
      });

      if (force || signature !== lastSignature) {
        lastSignature = signature;
        await onContentChanged(content);
      }
    } catch (err) {
      console.error("[resolver] Lỗi resolve nội dung:", err);
      onError?.(err instanceof Error ? err : new Error(String(err)));
    } finally {
      running = false;
    }
  };

  void tick();
  const timer = setInterval(() => void tick(), period);

  return {
    stop: () => clearInterval(timer),
    refresh: async () => {
      lastSignature = "";
      await tick(true);
    },
  };
}
