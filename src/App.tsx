import { useEffect, useState } from "react";
import { EmptyContentScreen } from "./components/screens/EmptyContentScreen";
import { LoadingScreen } from "./components/screens/LoadingScreen";
import { SettingsScreen } from "./components/screens/SettingsScreen";
import { ZoneRenderer } from "./components/zones/ZoneRenderer";
import { ensureDevicePaired } from "./core/auth/deviceAuth";
import { startCommandPollerLoop } from "./core/commands/commandPoller";
import { setCurrentLayoutInfo } from "./core/content/currentLayout";
import { registerForceSyncHandler } from "./core/content/forceSync";
import { startHeartbeatLoop } from "./core/heartbeat/heartbeat";
import { startOutboxFlushLoop } from "./core/offline/outbox";
import { startVolumeManager } from "./core/playback/volume";
import { startContentResolverLoop } from "./core/resolver/resolveContent";
import { useSettingsGate } from "./core/settings/useSettingsGate";
import { preloadPlaylistMedia } from "./core/sync/mediaSync";
import { startUpdateCheckLoop } from "./core/update/updateChecker";
import type { ResolvedContent } from "./types/domain";

const LOGO_URL = `${import.meta.env.BASE_URL}favicon.png`;

function App() {
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [content, setContent] = useState<ResolvedContent | null>(null);
  const settings = useSettingsGate();

  useEffect(() => {
    const cleanupFns: Array<() => void> = [];
    let disposed = false;

    (async () => {
      cleanupFns.push(startVolumeManager());
      cleanupFns.push(startOutboxFlushLoop());

      await ensureDevicePaired(setPairingCode);
      if (disposed) return;
      setPairingCode(null);

      cleanupFns.push(startHeartbeatLoop());
      cleanupFns.push(startCommandPollerLoop());
      cleanupFns.push(startUpdateCheckLoop());

      const resolver = startContentResolverLoop(async (resolved) => {
        setContent(resolved);

        if (resolved.type === "PLAYLIST" && resolved.layout) {
          setCurrentLayoutInfo({
            id: resolved.layout.id,
            name: resolved.layout.name,
          });
        } else {
          setCurrentLayoutInfo(null);
        }

        if (resolved.type === "PLAYLIST" && resolved.playlist) {
          await preloadPlaylistMedia(
            resolved.playlist.items.map((item) => item.media),
          );
        }

        if (resolved.type === "EMERGENCY" && resolved.emergency?.media) {
          await preloadPlaylistMedia([resolved.emergency.media]);
        }
      });

      cleanupFns.push(resolver.stop);
      cleanupFns.push(registerForceSyncHandler(resolver.refresh));
    })().catch((err) => {
      console.error("[app] Khởi động thất bại:", err);
    });

    return () => {
      disposed = true;
      cleanupFns.forEach((fn) => fn());
    };
  }, []);

  const settingsOverlay = settings.isOpen ? (
    <SettingsScreen onClose={settings.close} />
  ) : null;

  return (
    <>
      {renderContent(pairingCode, content)}
      {settingsOverlay}
    </>
  );
}

function renderContent(
  pairingCode: string | null,
  content: ResolvedContent | null,
) {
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
        logoUrl={LOGO_URL}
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
      <ZoneRenderer
        layout={content.layout}
        items={content.playlist.items}
        playlistId={content.playlist.id}
      />
    );
  }

  return <EmptyContentScreen logoUrl={LOGO_URL} accentColor="#4f8cff" />;
}

export default App;
