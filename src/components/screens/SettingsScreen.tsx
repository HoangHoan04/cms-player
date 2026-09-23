import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  useDeletePlaylistTarget,
  useMovePlaylistTarget,
} from "../../hooks/use-playlist-target";
import type { MovePlaylistAction } from "../../services";
import {
  clearStoredCredentials,
  getStoredCredentials,
} from "../../core/auth/deviceAuth";
import {
  getApiBaseUrl,
  getRuntimeConfig,
  isSameApiBaseUrl,
  saveRuntimeConfigOverride,
} from "../../core/config/runtimeConfig";
import { countPendingOutbox, flushOutbox } from "../../core/offline/outbox";
import { clearMediaCache } from "../../core/sync/mediaSync";
import { getPlatform } from "../../platform";
import type { Media, ResolvedContent } from "../../types/domain";
import { EContentType, EFileType } from "../../types/enums";

function getMediaDisplayName(media?: Media | null): string {
  if (!media) return "N/A";
  if (media.fileName) return media.fileName;
  if (media.fileUrl) {
    try {
      const url = new URL(media.fileUrl);
      const name = url.pathname.split("/").pop();
      if (name) return decodeURIComponent(name);
    } catch {
      const parts = media.fileUrl.split("/");
      const name = parts[parts.length - 1];
      if (name) return decodeURIComponent(name);
    }
  }
  return "Tệp đa phương tiện";
}

export function SettingsScreen({
  onClose,
  content,
  onRefresh,
}: {
  onClose: () => void;
  content: ResolvedContent | null;
  onRefresh?: () => Promise<void>;
}) {
  const config = getRuntimeConfig();
  const platform = getPlatform();
  const credentials = getStoredCredentials();

  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState(config.apiBaseUrl);
  const [deviceName, setDeviceName] = useState(config.deviceName ?? "");
  const [pendingCount, setPendingCount] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"config" | "queue">("config");
  const [busy, setBusy] = useState(false);

  const pinInputRef = useRef<HTMLInputElement>(null);
  const apiInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!unlocked) {
      const timer = setTimeout(() => {
        pinInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [unlocked]);

  useEffect(() => {
    if (unlocked && activeTab === "config") {
      const timer = setTimeout(() => {
        apiInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [unlocked, activeTab]);

  const { mutateAsync: movePlaylist } = useMovePlaylistTarget();
  const { mutateAsync: deletePlaylist } = useDeletePlaylistTarget();

  async function handleMovePlaylist(
    targetId: string,
    action: MovePlaylistAction,
  ) {
    setBusy(true);
    setMessage(null);
    try {
      await movePlaylist({ targetId, action });
      setMessage("Cập nhật thứ tự phát thành công");
      if (onRefresh) await onRefresh();
    } catch (err) {
      setMessage(`Không thể thay đổi độ ưu tiên: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlaylist(targetId: string) {
    if (
      !window.confirm(
        "Bạn có chắc chắn muốn xóa playlist này ra khỏi thiết bị không?",
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await deletePlaylist(targetId);
      setMessage("Đã xóa playlist thành công");
      if (onRefresh) await onRefresh();
    } catch (err) {
      setMessage(`Không thể xóa: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!unlocked) return;
    void countPendingOutbox().then(setPendingCount);
  }, [unlocked]);

  async function runAction(label: string, action: () => Promise<unknown>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage(`${label}: thành công`);
      setPendingCount(await countPendingOutbox());
    } catch (err) {
      setMessage(`${label}: thất bại — ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (!unlocked) {
    return (
      <div style={styles.backdrop}>
        <style>{`
          button:focus, input:focus, [tabindex="0"]:focus {
            outline: 3px solid #4f8cff !important;
            outline-offset: 2px !important;
            background-color: rgba(79, 140, 255, 0.15) !important;
            box-shadow: 0 0 12px rgba(79, 140, 255, 0.4) !important;
          }
        `}</style>
        <div style={styles.panel}>
          <h2 style={styles.heading}>Cấu hình thiết bị</h2>
          <p style={styles.hint}>Nhập mã PIN kỹ thuật để tiếp tục</p>

          <input
            ref={pinInputRef}
            style={styles.input}
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && pin === config.settingsPin) {
                setUnlocked(true);
              }
            }}
            placeholder="Mã PIN"
          />

          <div style={styles.row}>
            <button
              style={styles.primaryButton}
              onClick={() =>
                pin === config.settingsPin
                  ? setUnlocked(true)
                  : setMessage("Mã PIN không đúng")
              }
            >
              Mở khoá
            </button>
            <button style={styles.button} onClick={onClose}>
              Đóng
            </button>
          </div>

          {message ? <p style={styles.error}>{message}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.backdrop}>
      <style>{`
        @keyframes slide-in-right {
          from {
            transform: translateX(100%);
          }
          to {
            transform: translateX(0);
          }
        }
        button:focus, input:focus, [tabindex="0"]:focus {
          outline: 3px solid #4f8cff !important;
          outline-offset: 2px !important;
          background-color: rgba(79, 140, 255, 0.15) !important;
          box-shadow: 0 0 12px rgba(79, 140, 255, 0.4) !important;
        }
      `}</style>
      <div style={styles.panel}>
        <h2 style={styles.heading}>Cấu hình thiết bị</h2>
        <p style={styles.hint}>Quản lý trạng thái và hàng đợi phát</p>

        <div style={styles.tabsHeader}>
          <button
            style={
              activeTab === "config" ? styles.activeTabButton : styles.tabButton
            }
            onClick={() => setActiveTab("config")}
          >
            Cấu hình
          </button>
          <button
            style={
              activeTab === "queue" ? styles.activeTabButton : styles.tabButton
            }
            onClick={() => setActiveTab("queue")}
          >
            Hàng đợi phát
          </button>
        </div>

        {activeTab === "config" ? (
          <>
            <dl style={styles.infoGrid}>
              <dt style={styles.infoKey}>Nền tảng</dt>
              <dd style={styles.infoValue}>{platform.kind}</dd>
              <dt style={styles.infoKey}>Phiên bản app</dt>
              <dd style={styles.infoValue}>{platform.getAppVersion()}</dd>
              <dt style={styles.infoKey}>Trạng thái ghép nối</dt>
              <dd style={styles.infoValue}>
                {credentials?.deviceId
                  ? `Đã ghép nối${config.deviceName ? ` — ${config.deviceName}` : ""}`
                  : "Chưa ghép nối"}
              </dd>
              <dt style={styles.infoKey}>Hàng đợi chờ gửi</dt>
              <dd style={styles.infoValue}>{pendingCount} bản ghi</dd>
            </dl>

            <label style={styles.label}>
              Địa chỉ API server
              <input
                ref={apiInputRef}
                style={styles.input}
                value={apiBaseUrl}
                onChange={(e) => setApiBaseUrl(e.target.value)}
                placeholder="https://api.ten-ban.com/api"
                autoFocus
              />
              <span style={styles.fieldHint}>
                Nên dùng <code>https://</code> (một số máy chủ cloud yêu cầu
                https). Có thể nhập thiếu <code>/api</code> — app tự thêm. Đổi
                server sẽ huỷ ghép nối và hiện mã mới sau khi khởi động lại.
              </span>
            </label>

            <label style={styles.label}>
              Tên thiết bị (ghi chú tại chỗ)
              <input
                style={styles.input}
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="Sảnh tầng 1 - màn hình trái"
              />
            </label>

            <div style={styles.row}>
              <button
                style={styles.primaryButton}
                disabled={busy}
                onClick={() =>
                  void runAction("Lưu cấu hình", async () => {
                    const previousUrl = getRuntimeConfig().apiBaseUrl;
                    saveRuntimeConfigOverride({ apiBaseUrl, deviceName });
                    const resolvedUrl = getApiBaseUrl();
                    if (!isSameApiBaseUrl(previousUrl, apiBaseUrl)) {
                      clearStoredCredentials();
                    }
                    await getPlatform().saveRuntimeConfig?.({
                      apiBaseUrl: resolvedUrl,
                      deviceName: deviceName.trim() || undefined,
                    });
                    await getPlatform().setApiBaseUrl?.(resolvedUrl);
                    await getPlatform().restartApp();
                  })
                }
              >
                Lưu và khởi động lại
              </button>
              <button style={styles.button} disabled={busy} onClick={onClose}>
                Đóng
              </button>
            </div>

            <div style={styles.row}>
              <button
                style={styles.button}
                disabled={busy}
                onClick={() =>
                  void runAction("Xoá cache media", clearMediaCache)
                }
              >
                Xoá cache media
              </button>
              <button
                style={styles.button}
                disabled={busy}
                onClick={() => void runAction("Gửi lại hàng đợi", flushOutbox)}
              >
                Gửi lại hàng đợi
              </button>
              <button
                style={styles.dangerButton}
                disabled={busy}
                onClick={() =>
                  void runAction("Huỷ ghép nối", async () => {
                    clearStoredCredentials();
                    await getPlatform().restartApp();
                  })
                }
              >
                Huỷ ghép nối thiết bị
              </button>
            </div>
          </>
        ) : (
          <div style={styles.queueContainer}>
            {(() => {
              if (!content) {
                return (
                  <p style={styles.emptyText}>
                    Đang tải thông tin lịch trình phát...
                  </p>
                );
              }

              if (content.type === EContentType.NONE) {
                return (
                  <>
                    <p style={styles.emptyText}>
                      Không có lịch trình phát nào được áp dụng cho thiết bị
                      này.
                    </p>
                    <div style={{ ...styles.row, marginTop: 20 }}>
                      <button style={styles.button} onClick={onClose}>
                        Đóng
                      </button>
                    </div>
                  </>
                );
              }

              if (
                content.type === EContentType.EMERGENCY &&
                content.emergency
              ) {
                const media = content.emergency.media;
                return (
                  <>
                    <div style={styles.emergencyBanner}>ĐANG PHÁT KHẨN CẤP</div>
                    <div style={styles.queueCard}>
                      <div style={styles.queueCardHeader}>
                        <span style={styles.queueMediaId}>
                          {getMediaDisplayName(media)}
                        </span>
                        <span style={styles.badgeEmergency}>
                          {media?.fileType || "UNKNOWN"}
                        </span>
                      </div>
                      <div style={styles.queueCardDetail}>
                        <span>
                          Thời gian bắt đầu:{" "}
                          {content.emergency.startsAt
                            ? new Date(
                                content.emergency.startsAt,
                              ).toLocaleTimeString()
                            : "N/A"}
                        </span>
                        <span>
                          Hết hạn:{" "}
                          {content.emergency.expiresAt
                            ? new Date(
                                content.emergency.expiresAt,
                              ).toLocaleTimeString()
                            : "N/A"}
                        </span>
                      </div>
                    </div>
                    <div style={{ ...styles.row, marginTop: 20 }}>
                      <button style={styles.button} onClick={onClose}>
                        Đóng
                      </button>
                    </div>
                  </>
                );
              }

              if (content.type === EContentType.PLAYLIST && content.playlist) {
                const items = content.playlist.items || [];
                const zones = content.layout?.zonesJson || [];

                const itemsByZone = new Map<string, typeof items>();
                for (const item of items) {
                  const list = itemsByZone.get(item.zoneId) ?? [];
                  list.push(item);
                  itemsByZone.set(item.zoneId, list);
                }

                const zoneIds = Array.from(itemsByZone.keys());

                if (zoneIds.length === 0) {
                  return (
                    <>
                      <p style={styles.emptyText}>
                        Playlist không có vùng hiển thị nào hoạt động.
                      </p>
                      <div style={{ ...styles.row, marginTop: 20 }}>
                        <button style={styles.button} onClick={onClose}>
                          Đóng
                        </button>
                      </div>
                    </>
                  );
                }

                return (
                  <>
                    <h3 style={styles.subHeading}>
                      Playlist: {content.playlist.name || "Không tên"}
                    </h3>
                    {zoneIds.map((zoneId) => {
                      const zoneLabel =
                        (zones.find((z) => z.id === zoneId) as any)?.label ||
                        `Vùng ${zoneId}`;
                      const zoneItems = itemsByZone.get(zoneId) || [];

                      return (
                        <div key={zoneId} style={styles.zoneSection}>
                          <div style={styles.zoneTitle}>{zoneLabel}</div>
                          <div style={styles.queueList}>
                            {zoneItems.map((item, idx) => {
                              const mediaType =
                                item.media?.fileType || "UNKNOWN";
                              const isVideo =
                                mediaType === EFileType.VIDEO ||
                                mediaType === EFileType.STREAM;
                              const durationText = isVideo
                                ? "Tự động (Theo thời lượng video)"
                                : `${item.displayDuration} giây`;

                              return (
                                <div key={item.id} style={styles.queueItemRow}>
                                  <div style={styles.queueItemIndex}>
                                    {idx + 1}
                                  </div>
                                  <div style={styles.queueItemMain}>
                                    <span style={styles.queueItemMediaName}>
                                      {getMediaDisplayName(item.media)}
                                    </span>
                                    <span style={styles.queueItemDuration}>
                                      {durationText}
                                    </span>
                                  </div>
                                  <div style={styles.queueItemBadgeContainer}>
                                    <span style={getBadgeStyle(mediaType)}>
                                      {mediaType}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {content.queue && content.queue.length > 0 && (
                      <div
                        style={{
                          marginTop: "30px",
                          borderTop: "2px solid rgba(255,255,255,0.08)",
                          paddingTop: "20px",
                        }}
                      >
                        <h4
                          style={{
                            ...styles.subHeading,
                            marginBottom: "12px",
                            color: "#4f8cff",
                          }}
                        >
                          Danh sách Lịch phát hàng đợi (Theo độ ưu tiên)
                        </h4>
                        <div style={styles.queueList}>
                          {content.queue.map((q, idx) => {
                            const isFirst = idx === 0;
                            const isLast = idx === content.queue!.length - 1;
                            return (
                              <div
                                key={q.id}
                                style={{
                                  ...styles.queueItemRow,
                                  opacity: q.isActive ? 1 : 0.6,
                                  backgroundColor: q.isActive
                                    ? "rgba(22, 163, 74, 0.1)"
                                    : "transparent",
                                  padding: "12px",
                                  border: q.isActive
                                    ? "1px solid #16a34a"
                                    : "1px solid rgba(255,255,255,0.08)",
                                  borderRadius: "8px",
                                  marginBottom: "8px",
                                  display: "flex",
                                  alignItems: "center",
                                }}
                              >
                                <div style={styles.queueItemIndex}>
                                  {q.priority}
                                </div>
                                <div style={styles.queueItemMain}>
                                  <span
                                    style={{
                                      ...styles.queueItemMediaName,
                                      fontWeight: "bold",
                                    }}
                                  >
                                    {q.playlistName}
                                  </span>
                                  <span
                                    style={{
                                      ...styles.queueItemDuration,
                                      fontSize: "11px",
                                      color: "rgba(255,255,255,0.5)",
                                    }}
                                  >
                                    Khung giờ: {q.timeSlotName} | Lịch:{" "}
                                    {new Date(q.startDate).toLocaleDateString(
                                      "vi-VN",
                                    )}{" "}
                                    —{" "}
                                    {new Date(q.endDate).toLocaleDateString(
                                      "vi-VN",
                                    )}
                                  </span>
                                </div>
                                <div
                                  style={{
                                    display: "flex",
                                    gap: "6px",
                                    alignItems: "center",
                                    marginLeft: "12px",
                                  }}
                                >
                                  <span
                                    style={
                                      q.isActive
                                        ? styles.badgeActive
                                        : styles.badgeInactive
                                    }
                                  >
                                    {q.isActive ? "ĐANG PHÁT" : "CHỜ PHÁT"}
                                  </span>
                                  <button
                                    style={styles.actionBtn}
                                    disabled={isFirst || busy}
                                    onClick={() =>
                                      handleMovePlaylist(q.id, "top")
                                    }
                                    title="Lên đầu"
                                  >
                                    ⏮
                                  </button>
                                  <button
                                    style={styles.actionBtn}
                                    disabled={isFirst || busy}
                                    onClick={() =>
                                      handleMovePlaylist(q.id, "up")
                                    }
                                    title="Lên 1 cấp"
                                  >
                                    ▲
                                  </button>
                                  <button
                                    style={styles.actionBtn}
                                    disabled={isLast || busy}
                                    onClick={() =>
                                      handleMovePlaylist(q.id, "down")
                                    }
                                    title="Xuống 1 cấp"
                                  >
                                    ▼
                                  </button>
                                  <button
                                    style={styles.actionBtn}
                                    disabled={isLast || busy}
                                    onClick={() =>
                                      handleMovePlaylist(q.id, "bottom")
                                    }
                                    title="Xuống cuối"
                                  >
                                    ⏭
                                  </button>
                                  <button
                                    style={{
                                      ...styles.actionBtn,
                                      backgroundColor: "#dc2626",
                                      borderColor: "#dc2626",
                                      color: "#fff",
                                    }}
                                    disabled={busy}
                                    onClick={() => handleDeletePlaylist(q.id)}
                                    title="Xoá lịch phát"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div style={{ ...styles.row, marginTop: 20 }}>
                      <button style={styles.button} onClick={onClose}>
                        Đóng
                      </button>
                    </div>
                  </>
                );
              }

              return (
                <>
                  <p style={styles.emptyText}>
                    Không xác định được trạng thái phát.
                  </p>
                  <div style={{ ...styles.row, marginTop: 20 }}>
                    <button style={styles.button} onClick={onClose}>
                      Đóng
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {message ? <p style={styles.hint}>{message}</p> : null}
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    background: "rgba(6, 8, 12, 0.4)",
    display: "flex",
    alignItems: "stretch",
    justifyContent: "flex-end",
    boxSizing: "border-box",
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  panel: {
    width: "clamp(300px, 42vw, 560px)",
    height: "100%",
    boxSizing: "border-box",
    background: "#12161f",
    borderLeft: "1px solid rgba(255,255,255,0.08)",
    borderTopLeftRadius: "clamp(12px, 2vmin, 24px)",
    borderBottomLeftRadius: "clamp(12px, 2vmin, 24px)",
    padding: "clamp(16px, 3.5vmin, 28px)",
    color: "#fff",
    boxShadow: "-10px 0 40px rgba(0,0,0,0.5)",
    overflowY: "auto",
    animation: "slide-in-right 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards",
  },
  heading: {
    margin: "0 0 8px",
    fontSize: "clamp(18px, 3.5vmin, 26px)",
    fontWeight: 600,
  },
  hint: {
    margin: "4px 0 16px",
    color: "rgba(255,255,255,0.5)",
    fontSize: "clamp(11px, 2.2vmin, 15px)",
  },
  error: {
    margin: "12px 0 0",
    color: "#ff6b6b",
    fontSize: "clamp(11px, 2.2vmin, 15px)",
  },
  label: {
    display: "block",
    margin: "0 0 16px",
    fontSize: "clamp(11px, 2vmin, 14px)",
    color: "rgba(255,255,255,0.6)",
  },
  input: {
    display: "block",
    width: "100%",
    marginTop: 6,
    padding: "clamp(8px, 1.8vmin, 14px) clamp(10px, 2.2vmin, 18px)",
    borderRadius: "clamp(6px, 1.2vmin, 10px)",
    border: "1px solid rgba(255,255,255,0.12)",
    background: "#0b0e14",
    color: "#fff",
    fontSize: "clamp(12px, 2.2vmin, 16px)",
    outline: "none",
    boxSizing: "border-box",
  },
  row: {
    display: "flex",
    gap: "clamp(6px, 1.5vmin, 14px)",
    marginBottom: 12,
    flexWrap: "wrap",
  },
  button: {
    flex: "1 1 120px",
    padding: "clamp(8px, 1.8vmin, 14px) clamp(12px, 2.2vmin, 20px)",
    borderRadius: "clamp(6px, 1.2vmin, 10px)",
    border: "1px solid rgba(255,255,255,0.14)",
    background: "transparent",
    color: "#fff",
    fontSize: "clamp(11px, 2.1vmin, 15px)",
    cursor: "pointer",
    boxSizing: "border-box",
  },
  primaryButton: {
    flex: "1 1 160px",
    padding: "clamp(8px, 1.8vmin, 14px) clamp(12px, 2.2vmin, 20px)",
    borderRadius: "clamp(6px, 1.2vmin, 10px)",
    border: "none",
    background: "#4f8cff",
    color: "#fff",
    fontSize: "clamp(11px, 2.1vmin, 15px)",
    fontWeight: 600,
    cursor: "pointer",
    boxSizing: "border-box",
  },
  dangerButton: {
    flex: "1 1 160px",
    padding: "clamp(8px, 1.8vmin, 14px) clamp(12px, 2.2vmin, 20px)",
    borderRadius: "clamp(6px, 1.2vmin, 10px)",
    border: "1px solid rgba(255,107,107,0.4)",
    background: "transparent",
    color: "#ff6b6b",
    fontSize: "clamp(11px, 2.1vmin, 15px)",
    cursor: "pointer",
    boxSizing: "border-box",
  },
  infoGrid: {
    display: "grid",
    gridTemplateColumns: "auto 1fr",
    gap: "clamp(4px, 1vmin, 10px) clamp(12px, 2.2vmin, 24px)",
    margin: "0 0 20px",
    fontSize: "clamp(11px, 2vmin, 14px)",
  },
  infoKey: { color: "rgba(255,255,255,0.45)" },
  infoValue: { margin: 0, color: "#fff", wordBreak: "break-all" },
  fieldHint: {
    display: "block",
    marginTop: 6,
    fontSize: "clamp(10px, 1.8vmin, 13px)",
    color: "rgba(255,255,255,0.4)",
    lineHeight: 1.4,
  },
  tabsHeader: {
    display: "flex",
    gap: 8,
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    marginBottom: 20,
    paddingBottom: 2,
  },
  tabButton: {
    padding: "clamp(6px, 1.5vmin, 12px) clamp(10px, 2.2vmin, 20px)",
    background: "transparent",
    border: "none",
    color: "rgba(255,255,255,0.5)",
    fontSize: "clamp(12px, 2.2vmin, 16px)",
    fontWeight: 600,
    cursor: "pointer",
    borderBottom: "2px solid transparent",
  },
  activeTabButton: {
    padding: "clamp(6px, 1.5vmin, 12px) clamp(10px, 2.2vmin, 20px)",
    background: "transparent",
    border: "none",
    color: "#4f8cff",
    fontSize: "clamp(12px, 2.2vmin, 16px)",
    fontWeight: 600,
    cursor: "pointer",
    borderBottom: "2px solid #4f8cff",
  },
  queueContainer: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
    maxHeight: "none",
    overflowY: "visible",
    paddingRight: 6,
  },
  emptyText: {
    color: "rgba(255,255,255,0.4)",
    fontSize: "clamp(11px, 2vmin, 15px)",
    textAlign: "center",
    margin: "24px 0",
  },
  subHeading: {
    fontSize: "clamp(12px, 2.2vmin, 16px)",
    fontWeight: 600,
    color: "#e4e4e7",
    margin: "0 0 4px 0",
  },
  zoneSection: {
    backgroundColor: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.04)",
    borderRadius: "clamp(6px, 1.2vmin, 10px)",
    padding: "clamp(8px, 1.8vmin, 14px)",
    marginBottom: 12,
  },
  zoneTitle: {
    fontSize: "clamp(11px, 2vmin, 14px)",
    fontWeight: 700,
    color: "#a1a1aa",
    marginBottom: 8,
    borderBottom: "1px solid rgba(255,255,255,0.04)",
    paddingBottom: 4,
  },
  queueList: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  queueItemRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "clamp(6px, 1.2vmin, 10px) clamp(8px, 1.5vmin, 14px)",
    borderRadius: "clamp(4px, 1vmin, 8px)",
    backgroundColor: "rgba(255,255,255,0.01)",
    border: "1px solid rgba(255,255,255,0.02)",
  },
  queueItemIndex: {
    fontSize: "clamp(10px, 1.8vmin, 13px)",
    fontWeight: 600,
    color: "rgba(255,255,255,0.3)",
    width: 16,
    textAlign: "center",
  },
  queueItemMain: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    gap: 2,
  },
  queueItemMediaName: {
    fontSize: "clamp(11px, 2vmin, 14px)",
    fontWeight: 500,
    color: "#ffffff",
    wordBreak: "break-all",
  },
  queueItemDuration: {
    fontSize: "clamp(9px, 1.6vmin, 12px)",
    color: "rgba(255,255,255,0.4)",
  },
  queueItemBadgeContainer: {
    display: "flex",
    alignItems: "center",
  },
  emergencyBanner: {
    backgroundColor: "#b00020",
    color: "#fff",
    padding: "6px 12px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 700,
    textAlign: "center",
    letterSpacing: 1,
  },
  queueCard: {
    backgroundColor: "rgba(176,0,32,0.1)",
    border: "1px solid rgba(176,0,32,0.2)",
    borderRadius: 8,
    padding: 12,
  },
  queueCardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  queueMediaId: {
    fontSize: 13,
    fontWeight: 600,
  },
  badgeEmergency: {
    padding: "2px 6px",
    borderRadius: 4,
    fontSize: 10,
    fontWeight: 700,
    backgroundColor: "#b00020",
    color: "#fff",
  },
  queueCardDetail: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    fontSize: 12,
    color: "rgba(255,255,255,0.6)",
  },
  badgeActive: {
    padding: "2px 6px",
    borderRadius: 4,
    fontSize: 10,
    fontWeight: 700,
    backgroundColor: "#16a34a",
    color: "#fff",
  },
  badgeInactive: {
    padding: "2px 6px",
    borderRadius: 4,
    fontSize: 10,
    fontWeight: 700,
    backgroundColor: "#4b5563",
    color: "#fff",
  },
  actionBtn: {
    padding: "6px 10px",
    borderRadius: 4,
    border: "1px solid rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.05)",
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
    cursor: "pointer",
  },
} satisfies Record<string, CSSProperties>;

function getBadgeStyle(type: string): CSSProperties {
  let bg = "#555";
  if (type === "VIDEO") bg = "#e0a800";
  else if (type === "IMAGE") bg = "#28a745";
  else if (type === "AUDIO") bg = "#17a2b8";
  else if (type === "STREAM") bg = "#fd7e14";
  else if (type === "HTML5") bg = "#6f42c1";

  return {
    padding: "4px 8px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: "bold",
    color: "#fff",
    backgroundColor: bg,
    textTransform: "uppercase",
  };
}
