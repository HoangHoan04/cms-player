import type { MediaRef } from "../../platform";
import { getPlatform } from "../../platform";
import type { Media } from "../../types/domain";
import { postReliable } from "../offline/outbox";

import { ESyncStatus } from "../../types/enums";

function reportSyncStatus(
  mediaId: string,
  status: ESyncStatus,
  extra: { failedReason?: string; localChecksum?: string } = {},
): Promise<boolean> {
  return postReliable(
    "/player/device/content-sync/report",
    { mediaId, status, ...extra },
    { dedupeKey: `content-sync:${mediaId}` },
  );
}

function toMediaRef(media: Media): MediaRef {
  return { id: media.id, url: media.fileUrl, checksum: media.checksum };
}

const inFlight = new Map<string, Promise<string>>();

async function syncMedia(media: Media): Promise<string> {
  const platform = getPlatform();
  const ref = toMediaRef(media);

  // Kiểm tra cache
  const cached = await platform.lookupMedia(ref);
  if (cached?.checksumMatches) {
    // NẾU CACHE TRẢ VỀ URL appassets://, KIỂM TRA XEM CÓ PHẢI URL HỢP LỆ KHÔNG
    if (
      cached.url.startsWith("appassets://") ||
      cached.url.startsWith("http://10.0.2.2") ||
      cached.url.includes("appassets.androidplatform.net")
    ) {
      console.warn(
        `[mediaSync] Cache trả về URL nội bộ không hợp lệ: ${cached.url}, bỏ qua cache`,
      );
      // Xóa cache hỏng
      await platform.clearMediaCache();
      // Tiếp tục download lại
    } else {
      return cached.url;
    }
  }

  await reportSyncStatus(media.id, ESyncStatus.DOWNLOADING);

  try {
    // DOWNLOAD VÀ CACHE MEDIA
    const url = await platform.downloadMedia(ref);

    // KIỂM TRA URL TRẢ VỀ CÓ HỢP LỆ KHÔNG
    if (url.startsWith("appassets://") || url.startsWith("http://10.0.2.2") || url.includes("appassets.androidplatform.net")) {
      console.error(
        `[mediaSync] Platform trả về URL nội bộ không hợp lệ: ${url}`,
      );
      // Fallback: dùng fileUrl gốc từ API
      console.warn(
        `[mediaSync] Fallback to original fileUrl: ${media.fileUrl}`,
      );
      return media.fileUrl;
    }

    await reportSyncStatus(media.id, ESyncStatus.SYNCED, {
      localChecksum: media.checksum,
    });
    return url;
  } catch (err) {
    await reportSyncStatus(media.id, ESyncStatus.FAILED, {
      failedReason: (err as Error).message,
    });

    // FALLBACK: DÙNG URL GỐC TỪ API
    console.warn(
      `[mediaSync] Download failed, using original fileUrl: ${media.fileUrl}`,
    );
    return media.fileUrl;
  }
}

export function ensureMediaSynced(media: Media): Promise<string> {
  const existing = inFlight.get(media.id);
  if (existing) return existing;

  const task = syncMedia(media).finally(() => inFlight.delete(media.id));
  inFlight.set(media.id, task);
  return task;
}

export async function preloadPlaylistMedia(mediaList: Media[]): Promise<void> {
  // Preload tất cả media
  await Promise.allSettled(mediaList.map((media) => ensureMediaSynced(media)));
}

export async function clearMediaCache(): Promise<void> {
  inFlight.clear();
  await getPlatform().clearMediaCache();
}

// Helper kiểm tra URL hợp lệ
export function isValidMediaUrl(url: string): boolean {
  if (!url) return false;
  // URL hợp lệ: bắt đầu với http:// hoặc https:// và không phải localhost/android
  return (
    (url.startsWith("http://") || url.startsWith("https://")) &&
    !url.includes("10.0.2.2") &&
    !url.includes("appassets://") &&
    !url.includes("appassets.androidplatform.net") &&
    !url.includes("localhost")
  );
}

// Helper lấy URL tốt nhất
export function getBestMediaUrl(media: Media): string {
  // Luôn ưu tiên fileUrl từ API
  return media.fileUrl || "";
}
