import { useEffect, useState } from "react";
import { EmptyContentScreen } from "./components/screens/EmptyContentScreen";
import { LoadingScreen } from "./components/screens/LoadingScreen";
import { SettingsScreen } from "./components/screens/SettingsScreen";
import { ZoneRenderer } from "./components/zones/ZoneRenderer";
import { ensureDevicePaired } from "./core/auth/deviceAuth";
import { startCommandPollerLoop } from "./core/commands/commandPoller";
import { getApiBaseUrl } from "./core/config/runtimeConfig";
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
  const [startupError, setStartupError] = useState<string | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [contentError, setContentError] = useState<string | null>(null);
  const [content, setContent] = useState<ResolvedContent | null>(null);
  const settings = useSettingsGate();

  useEffect(() => {
    const cleanupFns: Array<() => void> = [];
    let disposed = false;

    (async () => {
      cleanupFns.push(startVolumeManager());
      cleanupFns.push(startOutboxFlushLoop());

      setStartupError(null);
      setContentError(null);
      setIsBooting(true);

      await ensureDevicePaired(setPairingCode);
      if (disposed) return;
      setPairingCode(null);
      setIsBooting(false);

      cleanupFns.push(startHeartbeatLoop());
      cleanupFns.push(startCommandPollerLoop());
      cleanupFns.push(startUpdateCheckLoop());

      const resolver = startContentResolverLoop(
        async (resolved) => {
          setContentError(null);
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
        },
        undefined,
        (err) => {
          if (!disposed) setContentError(err.message);
        },
      );

      cleanupFns.push(resolver.stop);
      cleanupFns.push(registerForceSyncHandler(resolver.refresh));
    })().catch((err) => {
      console.error("[app] Khởi động thất bại:", err);
      if (!disposed) {
        setPairingCode(null);
        setIsBooting(false);
        setStartupError((err as Error).message);
      }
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
      {renderContent(
        pairingCode,
        startupError,
        isBooting,
        contentError,
        content,
      )}
      {settingsOverlay}
    </>
  );
}

function renderContent(
  pairingCode: string | null,
  startupError: string | null,
  isBooting: boolean,
  contentError: string | null,
  content: ResolvedContent | null,
) {
  if (pairingCode) {
    const codeCharacters = pairingCode.toString().split("");

    return (
      <div
        className="pairing-screen"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          color: "#fff",
          background:
            "radial-gradient(circle at center, #1e1e24 0%, #111115 100%)",
          padding: 24,
          textAlign: "center",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: "0.5px",
            marginBottom: 8,
            color: "#e4e4e7",
          }}
        >
          Ghép nối thiết bị
        </div>

        <div
          style={{
            display: "flex",
            gap: 12,
            margin: "24px 0",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          {codeCharacters.map((char, index) => (
            <div
              key={index}
              style={{
                width: 64,
                height: 72,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(255, 255, 255, 0.06)",
                border: "2px solid rgba(255, 255, 255, 0.15)",
                borderRadius: 12,
                fontSize: 36,
                fontWeight: 700,
                color: "#ffffff",
                textTransform: "uppercase",
                boxShadow:
                  "0 4px 20px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255,255,255,0.1)",
                textShadow: "0 0 12px rgba(255, 255, 255, 0.4)",
              }}
            >
              {char}
            </div>
          ))}
        </div>

        <div
          style={{
            fontSize: 15,
            color: "#a1a1aa",
            maxWidth: 360,
            lineHeight: 1.6,
            background: "rgba(255, 255, 255, 0.03)",
            padding: "12px 20px",
            borderRadius: 30,
            border: "1px solid rgba(255, 255, 255, 0.05)",
            marginBottom: 24,
          }}
        >
          Nhập mã này vào{" "}
          <span style={{ color: "#fff", fontWeight: 500 }}>CMS Admin</span> →{" "}
          <span style={{ color: "#fff", fontWeight: 500 }}>Thiết bị</span> →{" "}
          <span style={{ color: "#fff", fontWeight: 500 }}>Ghép nối</span>
        </div>

        <div
          style={{
            fontSize: 12,
            color: "#71717a",
            letterSpacing: "0.5px",
            backgroundColor: "#1c1c21",
            padding: "6px 12px",
            borderRadius: 6,
            border: "1px dashed rgba(255,255,255,0.1)",
          }}
        >
          Bấm{" "}
          <kbd
            style={{
              background: "#27272a",
              padding: "2px 4px",
              borderRadius: 4,
              color: "#e4e4e7",
            }}
          >
            Ctrl + Alt + Shift + S
          </kbd>{" "}
          để đổi địa chỉ server
        </div>
      </div>
    );
  }

  if (startupError) {
    return (
      <div
        className="startup-error-screen"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          color: "#fff",
          background: "#1a1010",
          padding: 32,
          textAlign: "center",
          gap: 16,
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 600, color: "#ff8a8a" }}>
          Không khởi động được player
        </div>
        <div style={{ fontSize: 14, opacity: 0.55, wordBreak: "break-all" }}>
          Server hiện tại: {getApiBaseUrl()}
        </div>
        <div
          style={{
            maxWidth: 560,
            fontSize: 15,
            lineHeight: 1.5,
            color: "rgba(255,255,255,0.85)",
          }}
        >
          {startupError}
        </div>
        <div style={{ fontSize: 14, opacity: 0.6 }}>
          Mở cấu hình bằng Ctrl+Alt+Shift+S, kiểm tra URL API (phải có HTTPS nếu
          admin dùng HTTPS), rồi bấm &quot;Lưu và khởi động lại&quot;.
        </div>
      </div>
    );
  }

  if (isBooting && !pairingCode) {
    return (
      <LoadingScreen
        title="Đang kết nối server"
        subtitle={`Đang liên hệ ${getApiBaseUrl()}...`}
        accentColor="#4f8cff"
        logoUrl={LOGO_URL}
      />
    );
  }

  if (!content) {
    return (
      <LoadingScreen
        title="Đang tải nội dung"
        subtitle={
          contentError
            ? `Lỗi: ${contentError} — đang thử lại...`
            : "Đang đồng bộ dữ liệu với hệ thống..."
        }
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
