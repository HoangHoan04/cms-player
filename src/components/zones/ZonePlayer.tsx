import { useEffect, useRef, useState } from "react";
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

  const currentItem = items[currentIndex];

  useEffect(() => {
    if (!currentItem) return;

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
          goToNextItem();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentItem?.id]);
  useEffect(() => {
    if (!currentItem || loading || !blobUrl) return;
    if (currentItem.media.fileType !== "IMAGE") return;

    timerRef.current = setTimeout(() => {
      goToNextItem();
    }, currentItem.displayDuration * 1000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [currentItem?.id, loading, blobUrl]);

  function goToNextItem() {
    setCurrentIndex((prev) => (prev + 1) % items.length);
  }

  if (!currentItem) {
    return <div className="zone-empty">Không có nội dung</div>;
  }

  if (loading || !blobUrl) {
    return <div className="zone-loading">Đang tải...</div>;
  }

  if (currentItem.media.fileType === "VIDEO") {
    return (
      <video
        key={currentItem.id}
        src={blobUrl}
        autoPlay
        muted
        onEnded={goToNextItem}
        onError={goToNextItem}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    );
  }

  return (
    <img
      key={currentItem.id}
      src={blobUrl}
      alt={currentItem.media.id}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}
