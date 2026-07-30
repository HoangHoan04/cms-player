import { apiClient } from "../../api/client";
import type { ResolvedContent } from "../../types/domain";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import { extractApiErrorCode, formatApiError } from "../util/formatApiError";

/**
 * Error gữ lại errorCode từ server — dùng để map logic mà không phụ thuộc vào nội dung message.
 */
export class ApiError extends Error {
  readonly errorCode: string | null;
  constructor(message: string, errorCode: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.errorCode = errorCode;
  }
}

export async function resolveCurrentContent(): Promise<ResolvedContent> {
  const creds = getStoredCredentials();
  if (!creds?.deviceId)
    throw new Error("Chưa có deviceId — cần ghép nối thiết bị");

  const cacheKey = `resolved_content_${creds.deviceId}`;

  try {
    const { data } = await apiClient.get<{ data?: ResolvedContent }>(
      `/player/device/resolve-content/${creds.deviceId}`,
    );
    const resolved = (data.data ?? data) as ResolvedContent;
    localStorage.setItem(cacheKey, JSON.stringify(resolved));
    return resolved;
  } catch (err) {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      console.warn("[resolver] Lấy dữ liệu từ offline cache do lỗi mạng:", err);
      try {
        return JSON.parse(cached) as ResolvedContent;
      } catch (parseErr) {
        console.error("[resolver] Lỗi parse offline cache:", parseErr);
      }
    }
    throw new ApiError(formatApiError(err, "resolve-content"), extractApiErrorCode(err));
  }
}

export interface ContentResolverLoop {
  stop: () => void;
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
      onError?.(err instanceof Error ? err : new ApiError(String(err)));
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
