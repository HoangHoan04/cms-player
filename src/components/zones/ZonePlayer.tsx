import { useEffect, useRef, useState, type CSSProperties } from "react";
import { reportProofOfPlay } from "../../core/proof/proofOfPlay";
import { ensureMediaSynced } from "../../core/sync/mediaSync";
import type { ResolvedPlaylistItem } from "../../types/domain";

interface ZonePlayerProps {
  items: ResolvedPlaylistItem[];
}

export function ZonePlayer({ items }: ZonePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemStartedAt = useRef<Date | null>(null);

  const currentItem = items[currentIndex];

  useEffect(() => {
    if (!currentItem) return;

    itemStartedAt.current = new Date();
    let cancelled = false;
    setLoading(true);

    ensureMediaSynced(currentItem.media)
      .then((url) => {
        if (!cancelled) {
          setBlobUrl(url);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("[ZonePlayer] Lỗi load media:", err);
        if (!cancelled) {
          goToNextItem(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentItem?.id]);
  useEffect(() => {
    if (!currentItem || loading || !blobUrl) return;
    const type = currentItem.media.fileType;
    if (type === "VIDEO" || type === "AUDIO" || type === "STREAM") return;

    const durationMs =
      type === "HTML5" ? currentItem.displayDuration * 1000 : currentItem.displayDuration * 1000;

    timerRef.current = setTimeout(() => {
      goToNextItem(false);
    }, durationMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [currentItem?.id, loading, blobUrl]);

  function goToNextItem(skipped = false) {
    if (currentItem && itemStartedAt.current) {
      const durationServed = Math.max(
        0,
        Math.floor((Date.now() - itemStartedAt.current.getTime()) / 1000),
      );
      reportProofOfPlay(
        currentItem.media.id,
        itemStartedAt.current,
        durationServed,
        skipped ? "SKIPPED" : "SUCCESS",
      );
    }
    setCurrentIndex((prev) => (prev + 1) % items.length);
  }

  if (!currentItem) {
    return <div className="zone-empty">Không có nội dung</div>;
  }

  if (loading || !blobUrl) {
    return <div className="zone-loading">Đang tải...</div>;
  }

  const type = currentItem.media.fileType;

  const mediaContainerStyle: CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    background: "#000",
  };

  const mediaFitStyle: CSSProperties = {
    maxWidth: "100%",
    maxHeight: "100%",
    width: "100%",
    height: "100%",
    objectFit: "contain",
  };

  if (type === "VIDEO" || type === "STREAM") {
    return (
      <div style={mediaContainerStyle}>
        <video
          key={currentItem.id}
          src={blobUrl}
          autoPlay
          muted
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
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#111",
        }}
      >
        <audio
          key={currentItem.id}
          src={blobUrl}
          autoPlay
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
        src={blobUrl}
        title={currentItem.media.id}
        style={{ width: "100%", height: "100%", border: "none" }}
      />
    );
  }

  return (
    <div style={mediaContainerStyle}>
      <img
        key={currentItem.id}
        src={blobUrl}
        alt={currentItem.media.id}
        style={mediaFitStyle}
      />
    </div>
  );
}
