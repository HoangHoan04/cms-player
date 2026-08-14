import { useEffect, useRef, useState, type CSSProperties } from "react";
import { requiresMutedAutoplay } from "../../core/playback/volume";
import { reportProofOfPlay } from "../../core/proof/proofOfPlay";
import {
  ensureMediaSynced,
  invalidateCachedMedia,
  isLocalCachedMediaUrl,
  isOnline,
} from "../../core/sync/mediaSync";
import type { ResolvedPlaylistItem } from "../../types/domain";
import { EFileType, EPopStatus } from "../../types/enums";
import { DualVideo, recycleMediaEl } from "./DualVideo";

interface ZonePlayerProps {
  items: ResolvedPlaylistItem[];
  playlistId?: string;
}

function itemsSignature(items: ResolvedPlaylistItem[]): string {
  return items.map((i) => `${i.id}:${i.media.id}:${i.sortOrder}`).join("|");
}

function isAvType(type: string): boolean {
  return (
    type === EFileType.VIDEO ||
    type === EFileType.AUDIO ||
    type === EFileType.STREAM
  );
}

function isVideoType(type: string): boolean {
  return type === EFileType.VIDEO || type === EFileType.STREAM;
}

function expectedDurationSec(item: ResolvedPlaylistItem): number {
  return Math.max(
    Number(item.displayDuration) || 0,
    Number(item.media.duration) || 0,
    5,
  );
}

function watchdogMs(item: ResolvedPlaylistItem): number {
  return (expectedDurationSec(item) + 10) * 1000;
}

export function ZonePlayer({ items, playlistId }: ZonePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [urlMap, setUrlMap] = useState<Record<string, string>>({});
  const [activeReady, setActiveReady] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemStartedAt = useRef<Date | null>(null);
  const localFallbackTried = useRef(false);
  const advancingRef = useRef(false);
  const maxPlayedTime = useRef(0);
  const itemsSigRef = useRef("");
  const itemsRef = useRef(items);
  const urlMapRef = useRef(urlMap);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  itemsRef.current = items;
  urlMapRef.current = urlMap;

  const safeIndex =
    items.length === 0 ? 0 : Math.min(currentIndex, items.length - 1);
  const currentItem = items[safeIndex];
  const nextItem =
    items.length > 1 ? items[(safeIndex + 1) % items.length] : undefined;
  const isSingleItem = items.length === 1;
  const mediaUrl = currentItem ? (urlMap[currentItem.id] ?? null) : null;
  const nextUrl = nextItem ? (urlMap[nextItem.id] ?? null) : null;

  useEffect(() => {
    const sig = `${playlistId || ""}::${itemsSignature(items)}`;
    if (sig !== itemsSigRef.current) {
      const prev = itemsSigRef.current;
      itemsSigRef.current = sig;
      if (prev) {
        setCurrentIndex(0);
        setUrlMap({});
        setActiveReady(false);
        setBootLoading(true);
        setErrorDetails(null);
        localFallbackTried.current = false;
        maxPlayedTime.current = 0;
      }
    } else if (currentIndex >= items.length && items.length > 0) {
      setCurrentIndex(0);
    }
  }, [items, playlistId, currentIndex]);

  function clearTimers() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }

  function rememberUrl(itemId: string, url: string) {
    setUrlMap((prev) => {
      if (prev[itemId] === url) return prev;
      const list = itemsRef.current;
      const len = list.length;
      const idx = Math.min(currentIndex, Math.max(0, len - 1));
      const keep = new Set<string>([itemId]);
      if (len > 0) {
        keep.add(list[idx].id);
        keep.add(list[(idx + 1) % len].id);
        keep.add(list[(idx + 2) % len].id);
      }
      const next: Record<string, string> = {};
      for (const [id, value] of Object.entries(prev)) {
        if (keep.has(id)) next[id] = value;
      }
      next[itemId] = url;
      return next;
    });
  }

  function goToNextItem(skipped = false) {
    if (advancingRef.current) return;
    advancingRef.current = true;
    clearTimers();

    const list = itemsRef.current;
    const idx = Math.min(currentIndex, Math.max(0, list.length - 1));
    const item = list[idx];

    if (item && itemStartedAt.current) {
      const durationServed = Math.max(
        0,
        Math.floor((Date.now() - itemStartedAt.current.getTime()) / 1000),
      );
      void reportProofOfPlay(
        item.media.id,
        itemStartedAt.current,
        durationServed,
        skipped ? EPopStatus.SKIPPED : EPopStatus.SUCCESS,
        playlistId,
      );
    }

    localFallbackTried.current = false;
    maxPlayedTime.current = 0;
    setErrorDetails(null);

    const nextIdx = list.length === 0 ? 0 : (idx + 1) % list.length;
    const upcoming = list[nextIdx];
    const nextReady = Boolean(upcoming && urlMapRef.current[upcoming.id]);
    if (!nextReady) setActiveReady(false);

    setCurrentIndex(nextIdx);

    queueMicrotask(() => {
      advancingRef.current = false;
    });
  }

  function scheduleSkip(ms: number) {
    clearTimers();
    timerRef.current = setTimeout(() => goToNextItem(true), ms);
  }

  function startWatchdog(item: ResolvedPlaylistItem) {
    if (isSingleItem) return;
    if (watchdogRef.current) clearTimeout(watchdogRef.current);
    watchdogRef.current = setTimeout(() => {
      console.warn(
        `[ZonePlayer] Watchdog hết hạn cho ${item.media.id}, bỏ qua`,
      );
      goToNextItem(true);
    }, watchdogMs(item));
  }

  function isNearComplete(
    item: ResolvedPlaylistItem,
    el?: HTMLMediaElement,
  ): boolean {
    const expected = expectedDurationSec(item);
    const wallSec = itemStartedAt.current
      ? (Date.now() - itemStartedAt.current.getTime()) / 1000
      : 0;
    const played = Math.max(
      maxPlayedTime.current,
      el && Number.isFinite(el.currentTime) ? el.currentTime : 0,
    );
    const mediaDur =
      el && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : Number(item.media.duration) || expected;

    if (played >= mediaDur * 0.85) return true;
    if (wallSec >= expected * 0.85) return true;
    if (mediaDur - played <= 1.5 && played > 1) return true;
    return false;
  }

  useEffect(() => {
    if (!currentItem) return;

    itemStartedAt.current = new Date();
    localFallbackTried.current = false;
    maxPlayedTime.current = 0;
    setErrorDetails(null);

    let cancelled = false;
    const already = urlMapRef.current[currentItem.id];
    if (!already) setBootLoading(true);

    ensureMediaSynced(currentItem.media, { priority: 0 })
      .then((url) => {
        if (cancelled) return;
        rememberUrl(currentItem.id, url);
        setBootLoading(false);
      })
      .catch((err) => {
        const errorMsg = `Lỗi tải media: ${err instanceof Error ? err.message : String(err)}`;
        console.error("[ZonePlayer]", errorMsg);
        if (cancelled) return;
        setBootLoading(false);
        setErrorDetails(errorMsg);
        scheduleSkip(1200);
      });

    const list = itemsRef.current;
    if (list.length > 1) {
      const upcoming = [1, 2]
        .map((offset) => list[(safeIndex + offset) % list.length])
        .filter(Boolean) as ResolvedPlaylistItem[];

      upcoming.forEach((item, i) => {
        void ensureMediaSynced(item.media, { priority: i + 1 })
          .then((url) => {
            if (!cancelled) rememberUrl(item.id, url);
          })
          .catch(() => undefined);
      });
    }

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [currentItem?.id]);

  useEffect(() => {
    if (!currentItem || !mediaUrl || !activeReady) return;
    if (isAvType(currentItem.media.fileType)) return;

    clearTimers();
    timerRef.current = setTimeout(
      () => goToNextItem(false),
      Math.max(1, currentItem.displayDuration) * 1000,
    );
    return () => clearTimers();
  }, [currentItem?.id, mediaUrl, activeReady]);

  useEffect(() => {
    return () => {
      recycleMediaEl(audioRef.current);
    };
  }, []);

  async function handleMediaError(
    kind: "video" | "audio",
    el: HTMLMediaElement,
    mediaErrorCode?: number,
  ) {
    if (!currentItem || !mediaUrl) return;

    if (isNearComplete(currentItem, el)) {
      console.warn(
        `[ZonePlayer] Lỗi gần cuối ${kind} — coi như phát xong (${currentItem.media.id}, played=${maxPlayedTime.current.toFixed(1)}s)`,
      );
      goToNextItem(false);
      return;
    }

    const wallSec = itemStartedAt.current
      ? (Date.now() - itemStartedAt.current.getTime()) / 1000
      : 0;
    const earlyFailure = maxPlayedTime.current < 2 && wallSec < 5;

    const isLocalDisk = isLocalCachedMediaUrl(mediaUrl);
    const remoteUrl = currentItem.media.fileUrl;

    if (
      earlyFailure &&
      isLocalDisk &&
      !localFallbackTried.current &&
      remoteUrl &&
      mediaUrl !== remoteUrl &&
      isOnline()
    ) {
      localFallbackTried.current = true;
      console.warn(
        `[ZonePlayer] Lỗi ${kind} local sớm (${currentItem.media.id}). Thử remote.`,
      );
      void invalidateCachedMedia(currentItem.media.id);
      setActiveReady(false);
      rememberUrl(currentItem.id, remoteUrl);
      return;
    }

    let errorMsg = `Lỗi phát ${kind}`;
    if (mediaErrorCode === 3) errorMsg = "MEDIA_ERR_DECODE";
    else if (mediaErrorCode === 4) errorMsg = "MEDIA_ERR_SRC_NOT_SUPPORTED";
    else if (mediaErrorCode === 2) errorMsg = "MEDIA_ERR_NETWORK";

    console.error(
      `[ZonePlayer] ${errorMsg} (ID: ${currentItem.media.id}) URL: ${mediaUrl}`,
    );
    setErrorDetails(errorMsg);
    scheduleSkip(1200);
  }

  if (!currentItem) {
    return <div style={stageStyle}>Không có nội dung</div>;
  }

  const type = currentItem.media.fileType;
  const showCover =
    (!mediaUrl && bootLoading) ||
    (!mediaUrl && !activeReady) ||
    Boolean(errorDetails);

  return (
    <div style={stageStyle}>
      {isVideoType(type) && mediaUrl && (
        <DualVideo
          currentUrl={mediaUrl}
          nextUrl={
            nextItem && isVideoType(nextItem.media.fileType) ? nextUrl : null
          }
          loop={isSingleItem}
          muted={requiresMutedAutoplay()}
          visible={activeReady}
          onPlaying={() => {
            setActiveReady(true);
            setBootLoading(false);
            setErrorDetails(null);
            startWatchdog(currentItem);
          }}
          onEnded={() => goToNextItem(false)}
          onError={(el, code) => {
            void handleMediaError("video", el, code);
          }}
          onTimeUpdate={(t) => {
            if (t > maxPlayedTime.current) maxPlayedTime.current = t;
          }}
          style={mediaFitStyle}
        />
      )}

      {type === EFileType.AUDIO && mediaUrl && (
        <audio
          key={`${currentItem.id}:${mediaUrl}`}
          ref={audioRef}
          src={mediaUrl}
          autoPlay
          loop={isSingleItem}
          preload="auto"
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            if (Number.isFinite(t) && t > maxPlayedTime.current) {
              maxPlayedTime.current = t;
            }
          }}
          onPlaying={() => {
            setActiveReady(true);
            startWatchdog(currentItem);
          }}
          onEnded={() => goToNextItem(false)}
          onError={(e) => {
            void handleMediaError("audio", e.currentTarget);
          }}
        />
      )}

      {type === EFileType.HTML5 && mediaUrl && (
        <iframe
          key={currentItem.id}
          src={mediaUrl}
          title={currentItem.media.id}
          sandbox="allow-scripts allow-same-origin"
          onLoad={() => {
            setActiveReady(true);
            setBootLoading(false);
          }}
          style={{
            width: "100%",
            height: "100%",
            border: "none",
            opacity: activeReady ? 1 : 0,
          }}
        />
      )}

      {type !== EFileType.VIDEO &&
        type !== EFileType.STREAM &&
        type !== EFileType.AUDIO &&
        type !== EFileType.HTML5 &&
        mediaUrl && (
          <img
            key={currentItem.id}
            src={mediaUrl}
            alt=""
            onLoad={() => {
              setActiveReady(true);
              setBootLoading(false);
            }}
            onError={() => {
              setErrorDetails("IMAGE_LOAD_ERROR");
              scheduleSkip(1200);
            }}
            style={{
              ...mediaFitStyle,
              opacity: activeReady ? 1 : 0,
            }}
          />
        )}

      {showCover && (
        <div style={coverStyle}>
          <span style={coverTextStyle}>
            {errorDetails || "Đang tải nội dung…"}
          </span>
        </div>
      )}
    </div>
  );
}

const stageStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  overflow: "hidden",
  background: "#000",
  position: "relative",
  color: "#fff",
};

const mediaFitStyle: CSSProperties = {
  maxWidth: "100%",
  maxHeight: "100%",
  width: "100%",
  height: "100%",
  objectFit: "contain",
  background: "#000",
};

const coverStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  background: "#000",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 2,
};

const coverTextStyle: CSSProperties = {
  fontSize: 13,
  color: "rgba(255,255,255,0.55)",
  fontFamily: "system-ui, sans-serif",
};
