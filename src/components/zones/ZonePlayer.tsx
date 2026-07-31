import { useEffect, useRef, useState, type CSSProperties } from "react";
import { requiresMutedAutoplay } from "../../core/playback/volume";
import { reportProofOfPlay } from "../../core/proof/proofOfPlay";
import {
  ensureMediaSynced,
  invalidateCachedMedia,
  isAndroidCachedMediaUrl,
  isOnline,
  prefetchPlaylistMedia,
} from "../../core/sync/mediaSync";
import type { ResolvedPlaylistItem } from "../../types/domain";
import { EFileType, EPopStatus } from "../../types/enums";

interface ZonePlayerProps {
  items: ResolvedPlaylistItem[];
  playlistId?: string;
}

/** 1×1 black PNG — blocks Chromium's default gray Play glyph. */
const BLACK_POSTER =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQABAf8C5Z8AAAAASUVORK5CYII=";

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

function watchdogMs(item: ResolvedPlaylistItem): number {
  const display = Number(item.displayDuration) || 0;
  const mediaDuration = Number(item.media.duration) || 0;
  const base = Math.max(display, mediaDuration, 5);
  return (base + 8) * 1000;
}

function nearEnd(el: HTMLMediaElement): boolean {
  const { currentTime, duration } = el;
  if (!Number.isFinite(duration) || duration <= 0) return false;
  return currentTime / duration >= 0.9 || duration - currentTime <= 1.5;
}

export function ZonePlayer({ items, playlistId }: ZonePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resolved, setResolved] = useState<{
    itemId: string;
    url: string;
  } | null>(null);
  const [display, setDisplay] = useState<{
    item: ResolvedPlaylistItem;
    url: string;
  } | null>(null);
  const [mediaReady, setMediaReady] = useState(false);
  const [loadingHint, setLoadingHint] = useState(false);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemStartedAt = useRef<Date | null>(null);
  const localFallbackTried = useRef(false);
  const advancingRef = useRef(false);
  const playedRef = useRef(false);
  const itemsSigRef = useRef("");
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const safeIndex =
    items.length === 0 ? 0 : Math.min(currentIndex, items.length - 1);
  const currentItem = items[safeIndex];
  const isSingleItem = items.length === 1;

  const mediaUrl =
    currentItem && resolved?.itemId === currentItem.id ? resolved.url : null;

  useEffect(() => {
    const sig = `${playlistId || ""}::${itemsSignature(items)}`;
    if (sig !== itemsSigRef.current) {
      const prev = itemsSigRef.current;
      itemsSigRef.current = sig;
      if (prev) {
        setCurrentIndex(0);
        setResolved(null);
        setDisplay(null);
        setMediaReady(false);
        setErrorDetails(null);
        localFallbackTried.current = false;
        playedRef.current = false;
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
    playedRef.current = false;
    setMediaReady(false);
    setErrorDetails(null);
    setCurrentIndex((prev) => {
      if (list.length === 0) return 0;
      return (prev + 1) % list.length;
    });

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

  // Resolve current + prefetch next
  useEffect(() => {
    if (!currentItem) return;

    itemStartedAt.current = new Date();
    localFallbackTried.current = false;
    playedRef.current = false;
    setMediaReady(false);
    setErrorDetails(null);
    setLoadingHint(true);

    let cancelled = false;

    ensureMediaSynced(currentItem.media)
      .then((url) => {
        if (cancelled) return;
        setResolved({ itemId: currentItem.id, url });
        setDisplay({ item: currentItem, url });
        setLoadingHint(false);
      })
      .catch((err) => {
        const errorMsg = `Lỗi tải media: ${err instanceof Error ? err.message : String(err)}`;
        console.error("[ZonePlayer]", errorMsg);
        if (cancelled) return;
        setLoadingHint(false);
        setErrorDetails(errorMsg);
        scheduleSkip(1500);
      });

    const list = itemsRef.current;
    if (list.length > 1) {
      const nextMedia = [1, 2]
        .map((offset) => list[(safeIndex + offset) % list.length]?.media)
        .filter(Boolean);
      void prefetchPlaylistMedia(nextMedia as (typeof list)[0]["media"][]);
    }

    return () => {
      cancelled = true;
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.id]);

  // Image / HTML5 duration timer (after ready)
  useEffect(() => {
    if (!currentItem || !mediaUrl || !mediaReady) return;
    if (isAvType(currentItem.media.fileType)) return;

    clearTimers();
    timerRef.current = setTimeout(
      () => goToNextItem(false),
      Math.max(1, currentItem.displayDuration) * 1000,
    );
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.id, mediaUrl, mediaReady]);

  async function handleMediaError(
    kind: "video" | "audio",
    el: HTMLMediaElement,
    mediaErrorCode?: number,
  ) {
    if (!currentItem || !mediaUrl) return;

    // Near EOF Chromium sometimes fires error instead of ended — treat as success
    if (nearEnd(el)) {
      console.warn(
        `[ZonePlayer] Lỗi gần cuối ${kind} — coi như phát xong (${currentItem.media.id})`,
      );
      goToNextItem(false);
      return;
    }

    const isLocal = isAndroidCachedMediaUrl(mediaUrl);
    const remoteUrl = currentItem.media.fileUrl;
    const earlyFailure = !playedRef.current || el.currentTime < 2;

    if (
      isLocal &&
      earlyFailure &&
      !localFallbackTried.current &&
      remoteUrl &&
      mediaUrl !== remoteUrl &&
      isOnline()
    ) {
      localFallbackTried.current = true;
      console.warn(
        `[ZonePlayer] Lỗi ${kind} local sớm (${currentItem.media.id}). Fallback remote một lần + invalidate cache.`,
      );
      void invalidateCachedMedia(currentItem.media.id);
      setMediaReady(false);
      setResolved({ itemId: currentItem.id, url: remoteUrl });
      setDisplay({ item: currentItem, url: remoteUrl });
      return;
    }

    let errorMsg = `Lỗi phát ${kind}`;
    if (mediaErrorCode === 3) {
      errorMsg = "MEDIA_ERR_DECODE";
      void reportSyncStatusDecode(currentItem.media.id);
    } else if (mediaErrorCode === 4) {
      errorMsg = "MEDIA_ERR_SRC_NOT_SUPPORTED";
    } else if (mediaErrorCode === 2) {
      errorMsg = "MEDIA_ERR_NETWORK";
    }

    console.error(
      `[ZonePlayer] ${errorMsg} (ID: ${currentItem.media.id}) URL: ${mediaUrl}`,
    );
    setErrorDetails(errorMsg);
    scheduleSkip(1500);
  }

  function reportSyncStatusDecode(mediaId: string) {
    // Fire-and-forget via ensure path — import would cycle; use dynamic report
    void import("../../core/offline/outbox").then(({ postReliable }) =>
      postReliable(
        "/player/device/content-sync/report",
        { mediaId, status: "FAILED", failedReason: "DECODE_ERROR" },
        { dedupeKey: `content-sync:${mediaId}` },
      ),
    );
  }

  if (!currentItem && !display) {
    return (
      <div className="zone-empty" style={stageStyle}>
        Không có nội dung
      </div>
    );
  }

  const renderItem = mediaUrl && currentItem ? currentItem : display?.item;
  const renderUrl = mediaUrl && currentItem ? mediaUrl : display?.url;
  const type = renderItem?.media.fileType;
  const showCover =
    !renderUrl ||
    !mediaReady ||
    loadingHint ||
    Boolean(errorDetails);

  return (
    <div style={stageStyle}>
      {renderItem &&
        renderUrl &&
        (type === EFileType.VIDEO || type === EFileType.STREAM) && (
          <video
            key={`${renderItem.id}:${renderUrl}`}
            src={renderUrl}
            poster={BLACK_POSTER}
            autoPlay
            muted={requiresMutedAutoplay()}
            loop={isSingleItem && renderItem.id === currentItem?.id}
            playsInline
            controls={false}
            disablePictureInPicture
            preload="auto"
            onLoadedData={(e) => {
              if (renderItem.id !== currentItem?.id) return;
              void e.currentTarget.play().catch(() => {
                /* autoplay may need muted — VolumeManager handles */
              });
            }}
            onPlaying={() => {
              if (renderItem.id !== currentItem?.id) return;
              playedRef.current = true;
              setMediaReady(true);
              setLoadingHint(false);
              setErrorDetails(null);
              startWatchdog(renderItem);
            }}
            onCanPlay={() => {
              if (renderItem.id !== currentItem?.id) return;
              // Show once we can paint a frame even before playing event
              setMediaReady(true);
              setLoadingHint(false);
            }}
            onEnded={() => {
              if (renderItem.id === currentItem?.id) goToNextItem(false);
            }}
            onError={(e) => {
              if (renderItem.id !== currentItem?.id) return;
              void handleMediaError(
                "video",
                e.currentTarget,
                e.currentTarget.error?.code,
              );
            }}
            style={{
              ...mediaFitStyle,
              opacity: mediaReady && renderItem.id === currentItem?.id ? 1 : 0,
            }}
          />
        )}

      {renderItem && renderUrl && type === EFileType.AUDIO && (
        <div style={{ ...mediaFitStyle, opacity: mediaReady ? 1 : 0 }}>
          <audio
            key={`${renderItem.id}:${renderUrl}`}
            src={renderUrl}
            autoPlay
            loop={isSingleItem && renderItem.id === currentItem?.id}
            preload="auto"
            onPlaying={() => {
              if (renderItem.id !== currentItem?.id) return;
              playedRef.current = true;
              setMediaReady(true);
              startWatchdog(renderItem);
            }}
            onEnded={() => {
              if (renderItem.id === currentItem?.id) goToNextItem(false);
            }}
            onError={(e) => {
              if (renderItem.id !== currentItem?.id) return;
              void handleMediaError("audio", e.currentTarget);
            }}
          />
        </div>
      )}

      {renderItem && renderUrl && type === EFileType.HTML5 && (
        <iframe
          key={renderItem.id}
          src={renderUrl}
          title={renderItem.media.id}
          onLoad={() => {
            setMediaReady(true);
            setLoadingHint(false);
          }}
          style={{
            width: "100%",
            height: "100%",
            border: "none",
            opacity: mediaReady ? 1 : 0,
          }}
        />
      )}

      {renderItem &&
        renderUrl &&
        type !== EFileType.VIDEO &&
        type !== EFileType.STREAM &&
        type !== EFileType.AUDIO &&
        type !== EFileType.HTML5 && (
          <img
            key={renderItem.id}
            src={renderUrl}
            alt=""
            onLoad={() => {
              setMediaReady(true);
              setLoadingHint(false);
            }}
            onError={() => {
              setErrorDetails("IMAGE_LOAD_ERROR");
              scheduleSkip(1500);
            }}
            style={{
              ...mediaFitStyle,
              opacity: mediaReady ? 1 : 0,
            }}
          />
        )}

      {showCover && (
        <div style={coverStyle} aria-hidden={!loadingHint && !errorDetails}>
          {errorDetails ? (
            <span style={coverTextStyle}>{errorDetails}</span>
          ) : (
            <span style={coverTextStyle}>Đang tải nội dung…</span>
          )}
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
