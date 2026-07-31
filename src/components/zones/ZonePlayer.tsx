import { useEffect, useRef, useState, type CSSProperties } from "react";
import { requiresMutedAutoplay } from "../../core/playback/volume";
import { reportProofOfPlay } from "../../core/proof/proofOfPlay";
import { ensureMediaSynced } from "../../core/sync/mediaSync";
import type { ResolvedPlaylistItem } from "../../types/domain";
import { EFileType, EPopStatus } from "../../types/enums";

interface ZonePlayerProps {
  items: ResolvedPlaylistItem[];
  playlistId?: string;
}

export function ZonePlayer({ items, playlistId }: ZonePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resolved, setResolved] = useState<{
    itemId: string;
    url: string;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemStartedAt = useRef<Date | null>(null);

  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const currentItem = items[currentIndex];
  const isSingleItem = items.length === 1;
  const mediaUrl =
    currentItem && resolved?.itemId === currentItem.id ? resolved.url : null;

  useEffect(() => {
    if (!currentItem) return;

    itemStartedAt.current = new Date();
    let cancelled = false;
    setErrorDetails(null);

    ensureMediaSynced(currentItem.media)
      .then((url) => {
        if (!cancelled) setResolved({ itemId: currentItem.id, url });
      })
      .catch((err) => {
        const errorMsg = `Lỗi tải media: ${err instanceof Error ? err.message : String(err)}`;
        console.error("[ZonePlayer]", errorMsg);
        if (!cancelled) {
          setErrorDetails(errorMsg);
          timerRef.current = setTimeout(() => goToNextItem(true), 5000);
        }
      });

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [currentItem?.id]);

  useEffect(() => {
    if (!currentItem || !mediaUrl) return;

    const type = currentItem.media.fileType;
    if (
      type === EFileType.VIDEO ||
      type === EFileType.AUDIO ||
      type === EFileType.STREAM
    )
      return;

    timerRef.current = setTimeout(
      () => goToNextItem(false),
      currentItem.displayDuration * 1000,
    );

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [currentItem?.id, mediaUrl]);

  function goToNextItem(skipped = false) {
    if (currentItem && itemStartedAt.current) {
      const durationServed = Math.max(
        0,
        Math.floor((Date.now() - itemStartedAt.current.getTime()) / 1000),
      );
      void reportProofOfPlay(
        currentItem.media.id,
        itemStartedAt.current,
        durationServed,
        skipped ? EPopStatus.SKIPPED : EPopStatus.SUCCESS,
        playlistId,
      );
    }
    setCurrentIndex((prev) => (prev + 1) % items.length);
  }

  if (!currentItem) {
    return (
      <div className="zone-empty" style={errorScreenStyle}>
        Không có nội dung
      </div>
    );
  }

  if (errorDetails) {
    return (
      <div className="zone-error" style={errorScreenStyle}>
        <div
          style={{
            color: "#ff8a8a",
            fontWeight: "bold",
            fontSize: 14,
            marginBottom: 4,
          }}
        >
          Lỗi thiết bị phát
        </div>
        <div
          style={{
            fontSize: 11,
            color: "rgba(255,255,255,0.7)",
            wordBreak: "break-all",
            maxWidth: "90%",
          }}
        >
          {errorDetails}
        </div>
      </div>
    );
  }

  if (!mediaUrl) {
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
          ID: {currentItem.media.id}
        </div>
      </div>
    );
  }

  const type = currentItem.media.fileType;

  if (type === EFileType.VIDEO || type === EFileType.STREAM) {
    return (
      <div style={mediaContainerStyle}>
        <video
          key={currentItem.id}
          src={mediaUrl}
          autoPlay
          muted={requiresMutedAutoplay()}
          loop={isSingleItem}
          playsInline
          onEnded={() => goToNextItem(false)}
          onError={(e) => {
            const videoElement = e.currentTarget;

            // Fallback to remote URL if local appassets file cannot be read or is missing
            const isLocalUrl =
              mediaUrl &&
              (mediaUrl.includes("appassets.androidplatform.net") ||
                mediaUrl.startsWith("appassets://"));
            if (isLocalUrl && currentItem.media.fileUrl && mediaUrl !== currentItem.media.fileUrl) {
              console.warn(
                `[ZonePlayer] Lỗi video local (${currentItem.media.id}). Thử fallback sang fileUrl từ xa: ${currentItem.media.fileUrl}`,
              );
              setResolved({ itemId: currentItem.id, url: currentItem.media.fileUrl });
              return;
            }

            let errorMsg = "Lỗi phát video không xác định";
            if (videoElement.error) {
              switch (videoElement.error.code) {
                case 1:
                  errorMsg = "Lỗi tải video bị gián đoạn (MEDIA_ERR_ABORTED)";
                  break;
                case 2:
                  errorMsg = "Lỗi mạng khi tải video (MEDIA_ERR_NETWORK)";
                  break;
                case 3:
                  errorMsg =
                    "Lỗi giải mã/định dạng video không được hỗ trợ (MEDIA_ERR_DECODE)";
                  break;
                case 4:
                  errorMsg =
                    "Không tìm thấy video hoặc định dạng không hỗ trợ (MEDIA_ERR_SRC_NOT_SUPPORTED)";
                  break;
              }
            }
            console.error(
              `[ZonePlayer] Lỗi video (ID: ${currentItem.media.id}):`,
              errorMsg,
              "Source URL:",
              mediaUrl,
            );
            setErrorDetails(`Video error: ${errorMsg}. URL: ${mediaUrl}`);
            timerRef.current = setTimeout(() => goToNextItem(true), 5000);
          }}
          style={mediaFitStyle}
        />
      </div>
    );
  }

  if (type === EFileType.AUDIO) {
    return (
      <div style={audioContainerStyle}>
        <audio
          key={currentItem.id}
          src={mediaUrl}
          autoPlay
          loop={isSingleItem}
          onEnded={() => goToNextItem(false)}
          onError={() => {
            console.error(
              `[ZonePlayer] Lỗi phát audio (ID: ${currentItem.media.id})`,
            );
            setErrorDetails(
              `Audio playback error (ID: ${currentItem.media.id})`,
            );
            timerRef.current = setTimeout(() => goToNextItem(true), 5000);
          }}
        />
        <span style={{ color: "#fff" }}>♫ {currentItem.media.id}</span>
      </div>
    );
  }

  if (type === EFileType.HTML5) {
    return (
      <iframe
        key={currentItem.id}
        src={mediaUrl}
        title={currentItem.media.id}
        style={{ width: "100%", height: "100%", border: "none" }}
      />
    );
  }

  return (
    <div style={mediaContainerStyle}>
      <img
        key={currentItem.id}
        src={mediaUrl}
        alt={currentItem.media.id}
        style={mediaFitStyle}
      />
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
