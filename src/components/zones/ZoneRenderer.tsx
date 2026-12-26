import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Layout, ResolvedPlaylistItem } from "../../types/domain";
import { EOrientation } from "../../types/enums";
import { ZonePlayer } from "./ZonePlayer";

/** Chia khung hình theo bố cục, thu phóng cho vừa vùng chứa mà vẫn giữ tỉ lệ thiết kế */
export function ZoneRenderer({
  layout,
  items,
  playlistId,
  onReady,
}: {
  layout: Layout;
  items: ResolvedPlaylistItem[];
  playlistId?: string;
  /** Gọi khi có vùng đầu tiên bắt đầu phát */
  onReady?: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const portrait = layout.orientation === EOrientation.PORTRAIT;
  const width = layout.width || (portrait ? 1080 : 1920);
  const height = layout.height || (portrait ? 1920 : 1080);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const fit = () =>
      setScale(
        Math.min(stage.clientWidth / width, stage.clientHeight / height),
      );
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [width, height]);

  const itemsByZone = useMemo(() => {
    const map = new Map<string, ResolvedPlaylistItem[]>();
    [...items]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((item) =>
        map.set(item.zoneId, [...(map.get(item.zoneId) ?? []), item]),
      );
    return map;
  }, [items]);

  const zones = Array.isArray(layout.zonesJson) ? layout.zonesJson : [];

  return (
    <div ref={stageRef} className="stage">
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width,
          height,
          overflow: "hidden",
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {zones.map((zone) => (
          <div
            key={zone.id}
            style={{
              position: "absolute",
              left: `${zone.x}%`,
              top: `${zone.y}%`,
              width: `${zone.width}%`,
              height: `${zone.height}%`,
              overflow: "hidden",
            }}
          >
            <ZonePlayer
              items={itemsByZone.get(zone.id) ?? []}
              playlistId={playlistId}
              onReady={onReady}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
