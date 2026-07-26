import { useEffect, useState } from "react";
import { ZoneRenderer } from "./components/zones/ZoneRenderer";
import { ensureDevicePaired } from "./core/auth/deviceAuth";
import { startCommandPollerLoop } from "./core/commands/commandPoller";
import { startHeartbeatLoop } from "./core/heartbeat/heartbeat";
import { startContentResolverLoop } from "./core/resolver/resolveContent";
import { preloadPlaylistMedia } from "./core/sync/mediaSync";
import type { ResolvedContent } from "./types/domain";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

function App() {
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [content, setContent] = useState<ResolvedContent | null>(null);

  useEffect(() => {
    let cleanupFns: Array<() => void> = [];

    (async () => {
      const creds = await ensureDevicePaired(BASE_URL, setPairingCode);
      setPairingCode(null);

      cleanupFns.push(startHeartbeatLoop(creds.deviceId));
      cleanupFns.push(startCommandPollerLoop(creds.deviceId));
      cleanupFns.push(
        startContentResolverLoop(creds.deviceId, async (resolved) => {
          setContent(resolved);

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
      <div style={{ color: "#fff", background: "#000", height: "100vh" }}>
        Đang tải nội dung...
      </div>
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

  return (
    <div style={{ color: "#fff", background: "#000", height: "100vh" }}>
      Không có nội dung để phát
    </div>
  );
}

export default App;
