import { useEffect, useState, type CSSProperties } from "react";
import type { Layout, ResolvedPlaylistItem } from "../../types/domain";
import { ZonePlayer } from "./ZonePlayer";

import { EOrientation } from "../../types/enums";

interface ZoneRendererProps {
  layout: Layout;
  items: ResolvedPlaylistItem[];
  playlistId?: string;
}

export function ZoneRenderer({ layout, items, playlistId }: ZoneRendererProps) {
  const [windowSize, setWindowSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  useEffect(() => {
    function handleResize() {
      setWindowSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const itemsByZone = new Map<string, ResolvedPlaylistItem[]>();
  for (const item of items) {
    const list = itemsByZone.get(item.zoneId) ?? [];
    list.push(item);
    itemsByZone.set(item.zoneId, list);
  }
  for (const list of itemsByZone.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  const zones = Array.isArray(layout.zonesJson) ? layout.zonesJson : [];

  // Determine layout target dimensions
  const layoutW = layout.width || (layout.orientation === EOrientation.PORTRAIT ? 1080 : 1920);
  const layoutH = layout.height || (layout.orientation === EOrientation.PORTRAIT ? 1920 : 1080);

  // Calculate scaling factor to fit layout in viewport while maintaining aspect ratio
  const scale = Math.min(windowSize.width / layoutW, windowSize.height / layoutH);

  const containerStyle: CSSProperties = {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: `${layoutW}px`,
    height: `${layoutH}px`,
    transform: `translate(-50%, -50%) scale(${scale})`,
    transformOrigin: "center center",
    overflow: "hidden",
    backgroundColor: "#000",
  };

  return (
    <div
      className="player-viewport"
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        backgroundColor: "#000",
      }}
    >
      <div className="zone-renderer" style={containerStyle}>
        {zones.map((zone) => {
          const zoneItems = itemsByZone.get(zone.id) ?? [];

          if (zoneItems.length === 0) {
            console.warn(
              `[ZoneRenderer] Zone "${zone.id}" không có nội dung nào được gán`,
            );
          }

          return (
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
              <ZonePlayer items={zoneItems} playlistId={playlistId} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
