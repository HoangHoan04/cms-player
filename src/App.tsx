import { useEffect, useState } from "react";
import { EmptyContentScreen } from "./components/screens/EmptyContentScreen";
import { LoadingScreen } from "./components/screens/LoadingScreen";
import { ZoneRenderer } from "./components/zones/ZoneRenderer";
import { ensureDevicePaired } from "./core/auth/deviceAuth";
import { setCurrentLayoutInfo } from "./core/content/currentLayout";
import { startCommandPollerLoop } from "./core/commands/commandPoller";
import { startHeartbeatLoop } from "./core/heartbeat/heartbeat";
import { startContentResolverLoop } from "./core/resolver/resolveContent";
import { preloadPlaylistMedia } from "./core/sync/mediaSync";
import type { ResolvedContent } from "./types/domain";

function App() {
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [content, setContent] = useState<ResolvedContent | null>(null);

  useEffect(() => {
    let cleanupFns: Array<() => void> = [];

    (async () => {
      await ensureDevicePaired(setPairingCode);
      setPairingCode(null);

      cleanupFns.push(startHeartbeatLoop());
      cleanupFns.push(startCommandPollerLoop());
      cleanupFns.push(
        startContentResolverLoop(async (resolved) => {
          setContent(resolved);

          if (resolved.type === "PLAYLIST" && resolved.layout) {
            setCurrentLayoutInfo({
              id: resolved.layout.id,
              name: (resolved.layout as any).name,
            });
          } else {
            setCurrentLayoutInfo(null);
          }

          if (resolved.type === "PLAYLIST" && resolved.playlist) {
            const mediaList = resolved.playlist.items.map((item) => item.media);
            await preloadPlaylistMedia(mediaList);
          }

          if (resolved.type === "EMERGENCY" && resolved.emergency?.media) {
            await preloadPlaylistMedia([resolved.emergency.media]);
          }
        }),
      );
    })();

    return () => cleanupFns.forEach((fn) => fn());
  }, []);

  if (pairingCode) {
    return (
      <div
        className="pairing-screen"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          color: "#fff",
          background: "#111",
          fontSize: 32,
        }}
      >
        Nhập mã này vào CMS: <b style={{ marginLeft: 12 }}>{pairingCode}</b>
      </div>
    );
  }

  if (!content) {
    return (
      <LoadingScreen
        title="Đang tải nội dung"
        subtitle="Đang đồng bộ dữ liệu với hệ thống..."
        accentColor="#4f8cff"
        logoUrl="/favicon.png"
      />
    );
  }

  if (content.type === "EMERGENCY" && content.emergency) {
    return (
      <div
        className="emergency-screen"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          background: "#b00020",
          color: "#fff",
          fontSize: 40,
          textAlign: "center",
          padding: 24,
        }}
      >
        {content.emergency.message ?? "THÔNG BÁO KHẨN CẤP"}
      </div>
    );
  }

  if (content.type === "PLAYLIST" && content.playlist && content.layout) {
    return (
      <ZoneRenderer layout={content.layout} items={content.playlist.items} />
    );
  }

  return <EmptyContentScreen logoUrl="/favicon.png" accentColor="#4f8cff" />;
}

export default App;
