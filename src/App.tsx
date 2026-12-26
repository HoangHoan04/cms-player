import { Download, RefreshCw, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { EmergencyScreen } from "./components/screens/EmergencyScreen";
import { PairingScreen } from "./components/screens/PairingScreen";
import {
  ConnectingScreen,
  ContentErrorScreen,
  EmptyContentScreen,
  LoadingContentScreen,
  NoServerScreen,
  PendingApprovalScreen,
  StartupErrorScreen,
  UpdatingScreen,
} from "./components/screens/StateScreens";
import { WelcomeScreen } from "./components/screens/WelcomeScreen";
import { SettingsScreen } from "./components/settings/SettingsScreen";
import { Toast } from "./components/ui/Toast";
import { WindowFrame } from "./components/WindowFrame";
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
import { useNetworkNotice, useSyncProgress } from "./core/sync/useSyncProgress";
import { startUpdateCheckLoop } from "./core/update/updateChecker";
import { isPendingActivationError } from "./core/util/formatApiError";
import { getPlatform, type AppUpdateProgress } from "./platform";
import type { ResolvedContent } from "./types/domain";
import { EContentType } from "./types/enums";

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
  const [connected, setConnected] = useState(false);
  const [update, setUpdate] = useState<AppUpdateProgress | null>(null);
  const [readyPlaylistId, setReadyPlaylistId] = useState<string>();
  const sync = useSyncProgress();
  const offline = useNetworkNotice();

  useEffect(() => getPlatform().onUpdateProgress?.(setUpdate), []);

  useEffect(() => {
    // Lưu địa chỉ xong ứng dụng tự khởi động lại, không cần theo dõi thay đổi
    if (!getApiBaseUrl()) return;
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
          (isConnected) => {
            setConnected(isConnected);
            resolver.setSocketConnected(isConnected);
          },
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

  const hideWelcome = useCallback(() => setShowWelcome(false), []);
  const playlistId = content?.playlist?.id;
  const markReady = useCallback(
    () => setReadyPlaylistId(playlistId),
    [playlistId],
  );

  const showsPlaylist =
    content?.type === EContentType.PLAYLIST &&
    !!content.playlist &&
    !!content.layout;
  const isPlaying =
    !pairingInfo && !startupError && !isPendingApproval && showsPlaylist;
  // Chỉ che khi chưa phát được gì, đổi danh sách giữa chừng thì từng vùng tự báo đang tải
  const isFirstLoad = isPlaying && !readyPlaylistId;

  // Bản máy tính giấu con trỏ khi phát, chỗ nào cần bấm thì phải hiện lại
  const needsCursor =
    settings.isOpen || !!pairingInfo || !!startupError || !getApiBaseUrl();
  useEffect(() => {
    if (needsCursor) document.documentElement.dataset.cursor = "visible";
    else delete document.documentElement.dataset.cursor;
  }, [needsCursor]);

  // Tải bản mới mất vài phút nên vẫn phát tiếp, chỉ che màn hình lúc bắt đầu cài
  const isWatching = isPlaying && !isFirstLoad;
  const isEmergency = content?.type === EContentType.EMERGENCY;
  const isInstalling =
    !!update && (update.percent >= 100 || (!isWatching && !isEmergency));

  let screen: ReactNode;
  if (!getApiBaseUrl()) {
    screen = <NoServerScreen onOpenSettings={settings.open} />;
  } else if (pairingInfo) {
    screen = (
      <PairingScreen
        code={pairingInfo.code}
        ttlSec={pairingInfo.ttlSec}
        isExpired={pairingExpired}
        onResend={handleResendCode}
      />
    );
  } else if (startupError) {
    screen = (
      <StartupErrorScreen
        apiBaseUrl={getApiBaseUrl()}
        message={startupError}
        onRetry={handleResendCode}
        onOpenSettings={settings.open}
      />
    );
  } else if (isBooting) {
    screen = <ConnectingScreen apiBaseUrl={getApiBaseUrl()} />;
  } else if (isPendingApproval) {
    screen = <PendingApprovalScreen />;
  } else if (!content) {
    screen = contentError ? (
      <ContentErrorScreen message={contentError} />
    ) : (
      <LoadingContentScreen />
    );
  } else if (content.type === EContentType.EMERGENCY && content.emergency) {
    screen = <EmergencyScreen emergency={content.emergency} />;
  } else if (showsPlaylist) {
    screen = (
      <>
        <ZoneRenderer
          layout={content.layout!}
          items={content.playlist!.items}
          playlistId={playlistId}
          onReady={markReady}
        />
        {isFirstLoad && (
          <LoadingContentScreen done={sync.done} total={sync.total} />
        )}
      </>
    );
  } else {
    screen = <EmptyContentScreen />;
  }

  return (
    <WindowFrame
      connected={connected}
      status={
        isWatching
          ? "Đang phát"
          : connected
            ? "Đã kết nối"
            : "Chưa kết nối"
      }
      onOpenSettings={settings.open}
    >
      {/* Mở cài đặt thì chỉ giấu nội dung, đóng lại là phát tiếp ngay */}
      <div
        style={{
          display: settings.isOpen ? "none" : "block",
          width: "100%",
          height: "100%",
        }}
      >
        {screen}
        {isWatching && offline && (
          <Toast
            icon={WifiOff}
            title="Mất kết nối mạng"
            text="Vẫn phát nội dung đã tải về"
          />
        )}
        {isWatching && !offline && update && (
          <Toast
            icon={Download}
            title="Đang tải bản cập nhật"
            text={`${update.version ? `Phiên bản ${update.version}, ` : ""}${Math.round(update.percent)}%`}
            percent={update.percent}
          />
        )}
        {isWatching && !offline && !update && sync.total > 0 && (
          <Toast
            icon={RefreshCw}
            title="Đang đồng bộ nội dung mới"
            text={`Còn ${sync.total - sync.done} tệp`}
            percent={(sync.done / sync.total) * 100}
          />
        )}
      </div>
      {settings.isOpen && (
        <SettingsScreen
          onClose={settings.close}
          content={content}
          onRefresh={onRefreshContent || undefined}
        />
      )}
      {isInstalling && <UpdatingScreen {...update} />}
      {showWelcome && <WelcomeScreen onFinished={hideWelcome} />}
    </WindowFrame>
  );
}

export default App;
