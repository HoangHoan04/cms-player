import { useEffect, useRef, useState, type CSSProperties } from "react";
import { requiresMutedAutoplay } from "../../core/playback/volume";
import { reportProofOfPlay } from "../../core/proof/proofOfPlay";
import {
  ensureMediaSynced,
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
  return (base + 5) * 1000;
}

export function ZonePlayer({ items, playlistId }: ZonePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resolved, setResolved] = useState<{
    itemId: string;
    url: string;
  } | null>(null);
  /** Keep last successfully rendered media on screen while next item syncs. */
  const [display, setDisplay] = useState<{
    item: ResolvedPlaylistItem;
    url: string;
  } | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemStartedAt = useRef<Date | null>(null);
  const localFallbackTried = useRef(false);
  const advancingRef = useRef(false);
  const itemsSigRef = useRef("");
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const safeIndex =
    items.length === 0 ? 0 : Math.min(currentIndex, items.length - 1);
  const currentItem = items[safeIndex];
  const isSingleItem = items.length === 1;

  const mediaUrl =
    currentItem && resolved?.itemId === currentItem.id ? resolved.url : null;

  // Reset index only when playlist item identity changes
  useEffect(() => {
    const sig = `${playlistId || ""}::${itemsSignature(items)}`;
    if (sig !== itemsSigRef.current) {
      const prev = itemsSigRef.current;
      itemsSigRef.current = sig;
      // First mount or real identity change — reset playback position
      if (prev) {
        setCurrentIndex(0);
        setResolved(null);
        setDisplay(null);
        setErrorDetails(null);
        localFallbackTried.current = false;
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
    const idx = Math.min(
      currentIndex,
      Math.max(0, list.length - 1),
    );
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
    setErrorDetails(null);
    setCurrentIndex((prev) => {
      if (list.length === 0) return 0;
      return (prev + 1) % list.length;
    });

    // Allow next advance after state flush
    queueMicrotask(() => {
      advancingRef.current = false;
    });
  }

  function scheduleSkip(ms: number) {
    clearTimers();
    timerRef.current = setTimeout(() => goToNextItem(true), ms);
  }

  // Resolve current item URL + prefetch next
  useEffect(() => {
    if (!currentItem) return;

    itemStartedAt.current = new Date();
    localFallbackTried.current = false;
    let cancelled = false;
    setErrorDetails(null);

    const alreadyReady =
      resolved?.itemId === currentItem.id && Boolean(resolved.url);
    if (!alreadyReady) {
      setLoadingNext(true);
    }

    ensureMediaSynced(currentItem.media)
      .then((url) => {
        if (cancelled) return;
        setResolved({ itemId: currentItem.id, url });
        setDisplay({ item: currentItem, url });
        setLoadingNext(false);
      })
      .catch((err) => {
        const errorMsg = `Lỗi tải media: ${err instanceof Error ? err.message : String(err)}`;
        console.error("[ZonePlayer]", errorMsg);
        if (cancelled) return;
        setLoadingNext(false);
        setErrorDetails(errorMsg);
        scheduleSkip(2000);
      });

    // Prefetch next 2 items while current plays
    const list = itemsRef.current;
    if (list.length > 1) {
      const nextMedia = [1, 2].map(
        (offset) => list[(safeIndex + offset) % list.length]?.media,
      ).filter(Boolean);
      void prefetchPlaylistMedia(nextMedia as typeof list[0]["media"][]);
    }

    return () => {
      cancelled = true;
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-sync on item change
  }, [currentItem?.id]);

  // Image / HTML5 duration timer + AV watchdog
  useEffect(() => {
    if (!currentItem || !mediaUrl) return;

    clearTimers();

    if (!isAvType(currentItem.media.fileType)) {
      timerRef.current = setTimeout(
        () => goToNextItem(false),
        Math.max(1, currentItem.displayDuration) * 1000,
      );
      return () => clearTimers();
    }

    // VIDEO/AUDIO/STREAM: watchdog if onEnded never fires
    if (!isSingleItem) {
      watchdogRef.current = setTimeout(() => {
        console.warn(
          `[ZonePlayer] Watchdog hết hạn cho ${currentItem.media.id}, bỏ qua`,
        );
        goToNextItem(true);
      }, watchdogMs(currentItem));
    }

    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.id, mediaUrl, isSingleItem]);

  function handleMediaError(
    kind: "video" | "audio",
    mediaErrorCode?: number,
  ) {
    if (!currentItem || !mediaUrl) return;

    const isLocal = isAndroidCachedMediaUrl(mediaUrl);
    const remoteUrl = currentItem.media.fileUrl;

    if (
      isLocal &&
      !localFallbackTried.current &&
      remoteUrl &&
      mediaUrl !== remoteUrl &&
      isOnline()
    ) {
      localFallbackTried.current = true;
      console.warn(
        `[ZonePlayer] Lỗi ${kind} local (${currentItem.media.id}). Fallback remote một lần: ${remoteUrl}`,
      );
      setResolved({ itemId: currentItem.id, url: remoteUrl });
      setDisplay({ item: currentItem, url: remoteUrl });
      return;
    }

    let errorMsg = `Lỗi phát ${kind} không xác định`;
    if (mediaErrorCode != null) {
      switch (mediaErrorCode) {
        case 1:
          errorMsg = "MEDIA_ERR_ABORTED";
          break;
        case 2:
          errorMsg = "MEDIA_ERR_NETWORK";
          break;
        case 3:
          errorMsg = "MEDIA_ERR_DECODE";
          break;
        case 4:
          errorMsg = "MEDIA_ERR_SRC_NOT_SUPPORTED";
          break;
      }
    }

    console.error(
      `[ZonePlayer] ${errorMsg} (ID: ${currentItem.media.id}) URL: ${mediaUrl}`,
    );
    setErrorDetails(`${errorMsg}`);
    scheduleSkip(2000);
  }

  if (!currentItem && !display) {
    return (
      <div className="zone-empty" style={errorScreenStyle}>
        Không có nội dung
      </div>
    );
  }

  const renderItem = mediaUrl && currentItem ? currentItem : display?.item;
  const renderUrl = mediaUrl && currentItem ? mediaUrl : display?.url;

  if (!renderItem || !renderUrl) {
    return (
      <div className="zone-loading" style={errorScreenStyle}>
        <div
          style={{
            color: "#4f8cff",
            fontWeight: "bold",
            fontSize: 14,
            marginBottom: 4,
          }}
        >
          Đang tải nội dung...
        </div>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>
          ID: {currentItem?.media.id}
        </div>
      </div>
    );
  }

  const type = renderItem.media.fileType;
  const showBusy = loadingNext && resolved?.itemId !== currentItem?.id;

  return (
    <div style={mediaContainerStyle}>
      {(type === EFileType.VIDEO || type === EFileType.STREAM) && (
        <video
          key={`${renderItem.id}:${renderUrl}`}
          src={renderUrl}
          autoPlay
          muted={requiresMutedAutoplay()}
          loop={isSingleItem && renderItem.id === currentItem?.id}
          playsInline
          onEnded={() => {
            if (renderItem.id === currentItem?.id) goToNextItem(false);
          }}
          onError={(e) => {
            if (renderItem.id !== currentItem?.id) return;
            handleMediaError("video", e.currentTarget.error?.code);
          }}
          style={mediaFitStyle}
        />
      )}

      {type === EFileType.AUDIO && (
        <div style={audioContainerStyle}>
          <audio
            key={`${renderItem.id}:${renderUrl}`}
            src={renderUrl}
            autoPlay
            loop={isSingleItem && renderItem.id === currentItem?.id}
            onEnded={() => {
              if (renderItem.id === currentItem?.id) goToNextItem(false);
            }}
            onError={() => {
              if (renderItem.id !== currentItem?.id) return;
              handleMediaError("audio");
            }}
          />
          <span style={{ color: "#fff" }}>♫ {renderItem.media.id}</span>
        </div>
      )}

      {type === EFileType.HTML5 && (
        <iframe
          key={renderItem.id}
          src={renderUrl}
          title={renderItem.media.id}
          style={{ width: "100%", height: "100%", border: "none" }}
        />
      )}

      {type !== EFileType.VIDEO &&
        type !== EFileType.STREAM &&
        type !== EFileType.AUDIO &&
        type !== EFileType.HTML5 && (
          <img
            key={renderItem.id}
            src={renderUrl}
            alt={renderItem.media.id}
            style={mediaFitStyle}
          />
        )}

      {showBusy && (
        <div style={busyOverlayStyle}>Đang tải mục tiếp theo…</div>
      )}

      {errorDetails && (
        <div style={busyOverlayStyle}>{errorDetails}</div>
      )}
    </div>
  );
}

const mediaContainerStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  overflow: "hidden",
  background: "#000",
  position: "relative",
};

const audioContainerStyle: CSSProperties = {
  ...mediaContainerStyle,
  background: "#111",
};

const mediaFitStyle: CSSProperties = {
  maxWidth: "100%",
  maxHeight: "100%",
  width: "100%",
  height: "100%",
  objectFit: "contain",
};

const errorScreenStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  background: "#000",
  color: "#fff",
  padding: 16,
  boxSizing: "border-box",
  textAlign: "center",
};

const busyOverlayStyle: CSSProperties = {
  position: "absolute",
  right: 12,
  bottom: 12,
  background: "rgba(0,0,0,0.65)",
  color: "rgba(255,255,255,0.85)",
  fontSize: 11,
  padding: "6px 10px",
  borderRadius: 6,
  maxWidth: "70%",
  wordBreak: "break-all",
};
