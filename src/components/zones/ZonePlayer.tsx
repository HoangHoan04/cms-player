import { useEffect, useRef, useState, type CSSProperties } from "react";
import { requiresMutedAutoplay } from "../../core/playback/volume";
import { reportProofOfPlay } from "../../core/proof/proofOfPlay";
import { ensureMediaSynced } from "../../core/sync/mediaSync";
import type { ResolvedPlaylistItem } from "../../types/domain";

interface ZonePlayerProps {
  items: ResolvedPlaylistItem[];
  playlistId?: string;
}

export function ZonePlayer({ items, playlistId }: ZonePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  // Gắn URL với đúng item đã tải xong, nhờ vậy trạng thái "đang tải" suy ra được
  // mà không phải setState ngay trong thân effect.
  const [resolved, setResolved] = useState<{
    itemId: string;
    url: string;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemStartedAt = useRef<Date | null>(null);

  const currentItem = items[currentIndex];
  const isSingleItem = items.length === 1;
  const mediaUrl =
    currentItem && resolved?.itemId === currentItem.id ? resolved.url : null;

  useEffect(() => {
    if (!currentItem) return;

    itemStartedAt.current = new Date();
    let cancelled = false;

    ensureMediaSynced(currentItem.media)
      .then((url) => {
        if (!cancelled) setResolved({ itemId: currentItem.id, url });
      })
      .catch((err) => {
        console.error("[ZonePlayer] Lỗi load media:", err);
        if (!cancelled) goToNextItem(true);
      });

    return () => {
      cancelled = true;
    };
  }, [currentItem?.id]);

  useEffect(() => {
    if (!currentItem || !mediaUrl) return;

    const type = currentItem.media.fileType;
    // Video và audio tự chuyển khi phát hết, chỉ ảnh và HTML5 cần hẹn giờ
    if (type === "VIDEO" || type === "AUDIO" || type === "STREAM") return;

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
        skipped ? "SKIPPED" : "SUCCESS",
        playlistId,
      );
    }
    setCurrentIndex((prev) => (prev + 1) % items.length);
  }

  if (!currentItem) {
    return <div className="zone-empty">Không có nội dung</div>;
  }

  if (!mediaUrl) {
    return <div className="zone-loading">Đang tải...</div>;
  }

  const type = currentItem.media.fileType;

  if (type === "VIDEO" || type === "STREAM") {
    return (
      <div style={mediaContainerStyle}>
        <video
          key={currentItem.id}
          src={mediaUrl}
          autoPlay
          muted={requiresMutedAutoplay()}
          // Một item duy nhất thì onEnded không đổi được index, phải để video tự lặp
          loop={isSingleItem}
          playsInline
          onEnded={() => goToNextItem(false)}
          onError={() => goToNextItem(true)}
          style={mediaFitStyle}
        />
      </div>
    );
  }

  if (type === "AUDIO") {
    return (
      <div style={audioContainerStyle}>
        <audio
          key={currentItem.id}
          src={mediaUrl}
          autoPlay
          loop={isSingleItem}
          onEnded={() => goToNextItem(false)}
          onError={() => goToNextItem(true)}
        />
        <span style={{ color: "#fff" }}>♫ {currentItem.media.id}</span>
      </div>
    );
  }

  if (type === "HTML5") {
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
