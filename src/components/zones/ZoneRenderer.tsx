import type { Layout, ResolvedPlaylistItem } from "../../types/domain";
import { ZonePlayer } from "./ZonePlayer";

interface ZoneRendererProps {
  layout: Layout;
  items: ResolvedPlaylistItem[];
  playlistId?: string;
}

const DEFAULT_LAYOUT_WIDTH = 1920;
const DEFAULT_LAYOUT_HEIGHT = 1080;

export function ZoneRenderer({
  layout,
  items,
  playlistId,
}: ZoneRendererProps) {
  const layoutWidth = layout.width ?? DEFAULT_LAYOUT_WIDTH;
  const layoutHeight = layout.height ?? DEFAULT_LAYOUT_HEIGHT;

  const itemsByZone = new Map<string, ResolvedPlaylistItem[]>();
  for (const item of items) {
    const list = itemsByZone.get(item.zoneId) ?? [];
    list.push(item);
    itemsByZone.set(item.zoneId, list);
  }
  for (const list of itemsByZone.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  return (
    <div
      className="zone-renderer"
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        backgroundColor: "#000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        className="zone-canvas"
        style={{
          position: "relative",
          aspectRatio: `${layoutWidth} / ${layoutHeight}`,
          width: `min(100vw, calc(100vh * ${layoutWidth / layoutHeight}))`,
          height: `min(100vh, calc(100vw * ${layoutHeight / layoutWidth}))`,
          overflow: "hidden",
        }}
      >
        {layout.zonesJson.map((zone) => {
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
