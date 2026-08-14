import { useEffect, useState } from "react";
import { EmergencyScreen } from "./components/screens/EmergencyScreen";
import { EmptyContentScreen } from "./components/screens/EmptyContentScreen";
import { LoadingScreen } from "./components/screens/LoadingScreen";
import { PairingScreen } from "./components/screens/PairingScreen";
import { SettingsScreen } from "./components/screens/SettingsScreen";
import { WelcomeScreen } from "./components/screens/WelcomeScreen";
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
import {
  preloadPlaylistMedia,
  subscribeSyncState,
} from "./core/sync/mediaSync";
import { startUpdateCheckLoop } from "./core/update/updateChecker";
import { isPendingActivationError } from "./core/util/formatApiError";
import type { ResolvedContent } from "./types/domain";
import { EContentType } from "./types/enums";

const LOGO_URL = `${import.meta.env.BASE_URL}favicon.png`;

function App() {
  const [showWelcome, setShowWelcome] = useState(true);
  const [pairingInfo, setPairingInfo] = useState<{
    code: string;
    expiresAt: string;
    ttlSec: number;
  } | null>(null);
  const [pairingExpired, setPairingExpired] = useState(false);
  const [pairingTrigger, setPairingTrigger] = useState(0);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [contentError, setContentError] = useState<string | null>(null);
  const [isPendingApproval, setIsPendingApproval] = useState(false);
  const [content, setContent] = useState<ResolvedContent | null>(null);
  const [onRefreshContent, setOnRefreshContent] = useState<
    (() => Promise<void>) | null
  >(null);
  const settings = useSettingsGate();
  const [syncingCount, setSyncingCount] = useState(0);

  useEffect(() => {
    return subscribeSyncState(setSyncingCount);
  }, []);

  useEffect(() => {
    const cleanupFns: Array<() => void> = [];
    let disposed = false;
    const abortController = new AbortController();

    (async () => {
      cleanupFns.push(startVolumeManager());
      cleanupFns.push(startOutboxFlushLoop());

      setStartupError(null);
      setContentError(null);
      setIsBooting(true);
      setIsPendingApproval(false);
      setPairingExpired(false);

      await ensureDevicePaired((code, expiresAt, ttlSec) => {
        setPairingInfo({ code, expiresAt, ttlSec: ttlSec || 300 });
      }, abortController.signal);
      if (disposed) return;
      setPairingInfo(null);
      setIsBooting(false);

      const resolver = startContentResolverLoop(
        async (resolved) => {
          setContentError(null);
          setIsPendingApproval(false);
          setContent(resolved);

          if (resolved.type === EContentType.PLAYLIST && resolved.layout) {
            setCurrentLayoutInfo({
              id: resolved.layout.id,
              name: resolved.layout.name,
            });
          } else {
            setCurrentLayoutInfo(null);
          }

          if (resolved.type === EContentType.PLAYLIST && resolved.playlist) {
            void preloadPlaylistMedia(
              resolved.playlist.items.map((item) => item.media),
            );
          }

          if (
            resolved.type === EContentType.EMERGENCY &&
            resolved.emergency?.media
          ) {
            void preloadPlaylistMedia([resolved.emergency.media]);
          }
        },
        undefined,
        (err) => {
          if (disposed) return;
          if (isPendingActivationError(err)) {
            setIsPendingApproval(true);
            setContentError(null);
          } else {
            setIsPendingApproval(false);
            setContentError(err.message);
          }
        },
      );

      cleanupFns.push(resolver.stop);
      cleanupFns.push(registerForceSyncHandler(resolver.refresh));
      setOnRefreshContent(() => () => resolver.refresh());

      cleanupFns.push(startHeartbeatLoop());
      cleanupFns.push(
        startCommandPollerLoop(
          () => {
            console.log("[app] Thiết bị đã được kích hoạt realtime qua socket");
            setIsPendingApproval(false);
            void resolver.refresh();
          },
          undefined,
          (connected) => resolver.setSocketConnected(connected),
        ),
      );
      cleanupFns.push(startUpdateCheckLoop());
    })().catch((err) => {
      if (err?.message === "ABORTED" || disposed) return;
      console.error("[app] Khởi động thất bại:", err);
      setIsBooting(false);
      const errMsg = err?.message || "";
      if (errMsg.includes("hết hạn")) {
        setPairingExpired(true);
      } else if (isPendingActivationError(err)) {
        setPairingInfo(null);
        setIsPendingApproval(true);
      } else {
        setPairingInfo(null);
        setStartupError(errMsg);
      }
    });

    return () => {
      disposed = true;
      abortController.abort();
      cleanupFns.forEach((fn) => fn());
    };
  }, [pairingTrigger]);

  const handleResendCode = () => {
    setPairingExpired(false);
    setPairingInfo(null);
    setStartupError(null);
    setPairingTrigger((prev) => prev + 1);
  };

  const settingsOverlay = settings.isOpen ? (
    <SettingsScreen
      onClose={settings.close}
      content={content}
      onRefresh={onRefreshContent || undefined}
    />
  ) : null;

  if (showWelcome) {
    return <WelcomeScreen onFinished={() => setShowWelcome(false)} />;
  }

  return (
    <>
      <div
        style={{
          display: settings.isOpen ? "none" : "block",
          width: "100%",
          height: "100%",
        }}
      >
        {renderContent(
          pairingInfo,
          pairingExpired,
          handleResendCode,
          startupError,
          isBooting,
          contentError,
          isPendingApproval,
          content,
        )}
      </div>
      {settingsOverlay}

      {syncingCount > 0 && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 9999,
            background: "rgba(15, 23, 42, 0.85)",
            backdropFilter: "blur(8px)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            borderRadius: 16,
            padding: "12px 20px",
            display: "flex",
            alignItems: "center",
            gap: 12,
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.5)",
            fontFamily: "sans-serif",
            color: "#fff",
          }}
        >
          <div
            style={{
              width: 18,
              height: 18,
              borderRadius: "50%",
              border: "2px solid rgba(255, 255, 255, 0.1)",
              borderTopColor: "#4f8cff",
              animation: "spin 1s linear infinite",
            }}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#fff" }}>
              Đang đồng bộ dữ liệu
            </span>
            <span style={{ fontSize: 11, color: "rgba(255, 255, 255, 0.6)" }}>
              Còn lại {syncingCount} tệp...
            </span>
          </div>
        </div>
      )}
    </>
  );
}

function renderContent(
  pairingInfo: { code: string; expiresAt: string; ttlSec: number } | null,
  pairingExpired: boolean,
  onResendCode: () => void,
  startupError: string | null,
  isBooting: boolean,
  contentError: string | null,
  isPendingApproval: boolean,
  content: ResolvedContent | null,
) {
  if (pairingInfo) {
    return (
      <PairingScreen
        code={pairingInfo.code}
        ttlSec={pairingInfo.ttlSec}
        isExpired={pairingExpired}
        onResend={onResendCode}
      />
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

  if (isBooting && !pairingInfo) {
    return (
      <LoadingScreen
        title="Đang kết nối server"
        subtitle={`Đang liên hệ ${getApiBaseUrl()}...`}
        accentColor="#4f8cff"
        logoUrl={LOGO_URL}
      />
    );
  }

  if (isPendingApproval) {
    return (
      <div
        className="pending-approval-screen"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          color: "#fff",
          background:
            "radial-gradient(circle at center, #1a1a2e 0%, #0f0f1a 100%)",
          padding: 32,
          textAlign: "center",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          gap: 0,
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: "50%",
            border: "3px solid rgba(99, 179, 237, 0.2)",
            borderTop: "3px solid #63b3ed",
            marginBottom: 28,
            animation: "spin 1.2s linear infinite",
          }}
        />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: "#e2e8f0",
            marginBottom: 12,
          }}
        >
          Chờ phê duyệt kích hoạt
        </div>

        <div
          style={{
            fontSize: 15,
            color: "#94a3b8",
            maxWidth: 420,
            lineHeight: 1.7,
            marginBottom: 32,
          }}
        >
          Thiết bị đã ghép nối thành công và đang chờ quản trị viên phê duyệt.
          Trang này sẽ tự động tiếp tục khi được duyệt.
        </div>

        <div
          style={{
            background: "rgba(99, 179, 237, 0.08)",
            border: "1px solid rgba(99, 179, 237, 0.25)",
            borderRadius: 12,
            padding: "16px 24px",
            maxWidth: 460,
            textAlign: "left",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#63b3ed",
              letterSpacing: "0.8px",
              textTransform: "uppercase",
              marginBottom: 10,
            }}
          >
            Hướng dẫn cho quản trị viên
          </div>
          <div style={{ fontSize: 14, color: "#cbd5e1", lineHeight: 1.8 }}>
            1. Đăng nhập{" "}
            <span style={{ color: "#fff", fontWeight: 500 }}>CMS Admin</span>
            <br />
            2. Vào{" "}
            <span style={{ color: "#fff", fontWeight: 500 }}>
              Quản lý thiết bị
            </span>{" "}
            →{" "}
            <span style={{ color: "#fff", fontWeight: 500 }}>
              Thiết bị chờ duyệt
            </span>
            <br />
            3. Tìm thiết bị vừa kết nối → bấm{" "}
            <span style={{ color: "#4ade80", fontWeight: 600 }}>
              Phê duyệt ✓
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (!content) {
    return (
      <LoadingScreen
        title="Đang tải nội dung"
        subtitle={
          contentError
            ? `${contentError} — đang thử lại...`
            : "Đang đồng bộ dữ liệu với hệ thống..."
        }
        accentColor="#4f8cff"
        logoUrl={LOGO_URL}
      />
    );
  }

  if (content.type === EContentType.EMERGENCY && content.emergency) {
    return <EmergencyScreen emergency={content.emergency} />;
  }

  if (
    content.type === EContentType.PLAYLIST &&
    content.playlist &&
    content.layout
  ) {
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
