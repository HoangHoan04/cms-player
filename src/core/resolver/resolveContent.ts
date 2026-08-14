import { apiClient } from "../../api/client";
import type { ResolvedContent } from "../../types/domain";
import { EContentType } from "../../types/enums";
import { getStoredCredentials } from "../auth/deviceAuth";
import { getRuntimeConfig } from "../config/runtimeConfig";
import { extractApiErrorCode, formatApiError } from "../util/formatApiError";

export class ApiError extends Error {
  readonly errorCode: string | null;
  constructor(message: string, errorCode: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.errorCode = errorCode;
  }
}

export function contentSignature(content: ResolvedContent): string {
  if (content.type === EContentType.EMERGENCY || content.emergency) {
    return JSON.stringify({
      type: content.type,
      id: content.emergency?.id ?? null,
      mediaId:
        content.emergency?.mediaId ?? content.emergency?.media?.id ?? null,
      validUntil: content.validUntil ?? null,
    });
  }

  const playlist = content.playlist;
  const items = playlist?.items ?? [];
  return JSON.stringify({
    type: content.type,
    id: playlist?.id ?? null,
    updatedHint: content.validUntil ?? null,
    items: items.map((i) => ({
      id: i.id,
      mediaId: i.media?.id,
      sortOrder: i.sortOrder,
      zoneId: i.zoneId,
      displayDuration: i.displayDuration,
      fileUrl: i.media?.fileUrl,
      checksum: i.media?.checksum,
    })),
  });
}

export async function resolveCurrentContent(): Promise<ResolvedContent> {
  const creds = getStoredCredentials();
  if (!creds?.deviceId)
    throw new Error("Chưa có deviceId — cần ghép nối thiết bị");

  const cacheKey = `resolved_content_${creds.deviceId}`;
  const etagKey = `resolved_content_etag_${creds.deviceId}`;

  try {
    const etag = localStorage.getItem(etagKey) || undefined;
    const response = await apiClient.get<{ data?: ResolvedContent }>(
      `/player/device/resolve-content/${creds.deviceId}`,
      {
        headers: etag ? { "If-None-Match": etag } : undefined,
        validateStatus: (status) =>
          (status >= 200 && status < 300) || status === 304,
      },
    );

    if (response.status === 304) {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached) as ResolvedContent;
      }
    }

    const resolved = (response.data.data ?? response.data) as ResolvedContent;
    localStorage.setItem(cacheKey, JSON.stringify(resolved));
    const newEtag = response.headers?.etag || response.headers?.ETag;
    if (newEtag) localStorage.setItem(etagKey, String(newEtag));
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
    throw new ApiError(
      formatApiError(err, "resolve-content"),
      extractApiErrorCode(err),
    );
  }
}

export interface ContentResolverLoop {
  stop: () => void;
  refresh: () => Promise<void>;
  setSocketConnected: (connected: boolean) => void;
}

export function startContentResolverLoop(
  onContentChanged: (content: ResolvedContent) => void | Promise<void>,
  intervalMs?: number,
  onError?: (err: Error) => void,
): ContentResolverLoop {
  const backupPeriod =
    intervalMs ?? getRuntimeConfig().contentPollIntervalSec * 1000;
  const fastPeriod = Math.min(30_000, backupPeriod);

  let lastSignature = "";
  let running = false;
  let socketConnected = false;
  let validUntilTimer: ReturnType<typeof setTimeout> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const clearValidUntilTimer = () => {
    if (validUntilTimer) {
      clearTimeout(validUntilTimer);
      validUntilTimer = null;
    }
  };

  const scheduleValidUntil = (content: ResolvedContent) => {
    clearValidUntilTimer();
    if (!content.validUntil) return;
    const at = Date.parse(content.validUntil);
    if (Number.isNaN(at)) return;
    const delay = Math.max(1_000, at - Date.now() + 500);
    const capped = Math.min(delay, 6 * 60 * 60 * 1000);
    validUntilTimer = setTimeout(() => {
      void tick(true);
    }, capped);
  };

  const tick = async (force = false) => {
    if (running) return;
    running = true;

    try {
      const content = await resolveCurrentContent();
      const signature = contentSignature(content);

      if (force || signature !== lastSignature) {
        lastSignature = signature;
        await onContentChanged(content);
      }
      scheduleValidUntil(content);
    } catch (err) {
      console.error("[resolver] Lỗi resolve nội dung:", err);
      onError?.(err instanceof Error ? err : new ApiError(String(err)));
    } finally {
      running = false;
    }
  };

  const restartInterval = () => {
    if (timer) clearInterval(timer);
    const period = socketConnected ? backupPeriod : fastPeriod;
    timer = setInterval(() => void tick(), period);
  };

  void tick();
  restartInterval();

  return {
    stop: () => {
      if (timer) clearInterval(timer);
      clearValidUntilTimer();
    },
    refresh: async () => {
      lastSignature = "";
      await tick(true);
    },
    setSocketConnected: (connected: boolean) => {
      socketConnected = connected;
      restartInterval();
    },
  };
}
