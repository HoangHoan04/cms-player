import { useEffect, useState, type CSSProperties } from "react";
import { getPlatform } from "../../platform";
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

interface SettingsScreenProps {
  onClose: () => void;
}

export function SettingsScreen({ onClose }: SettingsScreenProps) {
  const config = getRuntimeConfig();
  const platform = getPlatform();
  const credentials = getStoredCredentials();

  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState(config.apiBaseUrl);
  const [deviceLabel, setDeviceLabel] = useState(config.deviceLabel ?? "");
  const [pendingCount, setPendingCount] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        <div style={styles.panel}>
          <h2 style={styles.heading}>Cấu hình thiết bị</h2>
          <p style={styles.hint}>Nhập mã PIN kỹ thuật để tiếp tục</p>

          <input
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
      <div style={styles.panel}>
        <h2 style={styles.heading}>Cấu hình thiết bị</h2>

        <dl style={styles.infoGrid}>
          <dt style={styles.infoKey}>Nền tảng</dt>
          <dd style={styles.infoValue}>{platform.kind}</dd>
          <dt style={styles.infoKey}>Phiên bản app</dt>
          <dd style={styles.infoValue}>{platform.getAppVersion()}</dd>
          <dt style={styles.infoKey}>Trạng thái ghép nối</dt>
          <dd style={styles.infoValue}>
            {credentials?.deviceId
              ? `Đã ghép — ${credentials.deviceId}`
              : "Chưa ghép nối"}
          </dd>
          {platform.getInstallId?.() ? (
            <>
              <dt style={styles.infoKey}>Mã cài đặt máy</dt>
              <dd style={styles.infoValue}>{platform.getInstallId()}</dd>
            </>
          ) : null}
          <dt style={styles.infoKey}>Hàng đợi chờ gửi</dt>
          <dd style={styles.infoValue}>{pendingCount} bản ghi</dd>
        </dl>

        <label style={styles.label}>
          Địa chỉ API server
          <input
            style={styles.input}
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            placeholder="https://api.ten-ban.com/api"
          />
          <span style={styles.fieldHint}>
            Dùng <code>https://</code> (Railway không hỗ trợ http). Có thể nhập thiếu <code>/api</code> — app tự thêm. Đổi server sẽ huỷ ghép nối và hiện mã mới sau khi khởi động lại.
          </span>
        </label>

        <label style={styles.label}>
          Nhãn thiết bị (ghi chú tại chỗ)
          <input
            style={styles.input}
            value={deviceLabel}
            onChange={(e) => setDeviceLabel(e.target.value)}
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
                saveRuntimeConfigOverride({ apiBaseUrl, deviceLabel });
                const resolvedUrl = getApiBaseUrl();
                // Đổi server = thiết bị phải ghép lại, nếu không app giữ token cũ và không hiện mã
                if (!isSameApiBaseUrl(previousUrl, apiBaseUrl)) {
                  clearStoredCredentials();
                }
                await getPlatform().saveRuntimeConfig?.({
                  apiBaseUrl: resolvedUrl,
                  deviceLabel: deviceLabel.trim() || undefined,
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
            onClick={() => void runAction("Xoá cache media", clearMediaCache)}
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
        </div>

        <div style={styles.row}>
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
    background: "rgba(6, 8, 12, 0.92)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  panel: {
    width: "min(560px, 100%)",
    maxHeight: "100%",
    overflowY: "auto",
    background: "#12161f",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 16,
    padding: 28,
    color: "#fff",
    boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
  },
  heading: { margin: "0 0 4px", fontSize: 22, fontWeight: 600 },
  hint: { margin: "8px 0 16px", color: "rgba(255,255,255,0.5)", fontSize: 14 },
  error: { margin: "12px 0 0", color: "#ff6b6b", fontSize: 14 },
  label: {
    display: "block",
    margin: "0 0 16px",
    fontSize: 13,
    color: "rgba(255,255,255,0.6)",
  },
  input: {
    display: "block",
    width: "100%",
    marginTop: 6,
    padding: "12px 14px",
    borderRadius: 10,
    border: "1px solid rgba(255,255,255,0.12)",
    background: "#0b0e14",
    color: "#fff",
    fontSize: 15,
    outline: "none",
  },
  row: { display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" },
  button: {
    flex: "1 1 160px",
    padding: "12px 16px",
    borderRadius: 10,
    border: "1px solid rgba(255,255,255,0.14)",
    background: "transparent",
    color: "#fff",
    fontSize: 14,
    cursor: "pointer",
  },
  primaryButton: {
    flex: "1 1 200px",
    padding: "12px 16px",
    borderRadius: 10,
    border: "none",
    background: "#4f8cff",
    color: "#fff",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  dangerButton: {
    flex: "1 1 200px",
    padding: "12px 16px",
    borderRadius: 10,
    border: "1px solid rgba(255,107,107,0.4)",
    background: "transparent",
    color: "#ff6b6b",
    fontSize: 14,
    cursor: "pointer",
  },
  infoGrid: {
    display: "grid",
    gridTemplateColumns: "auto 1fr",
    gap: "6px 16px",
    margin: "0 0 20px",
    fontSize: 13,
  },
  infoKey: { color: "rgba(255,255,255,0.45)" },
  infoValue: { margin: 0, color: "#fff", wordBreak: "break-all" },
  fieldHint: {
    display: "block",
    marginTop: 6,
    fontSize: 12,
    color: "rgba(255,255,255,0.4)",
    lineHeight: 1.4,
  },
} satisfies Record<string, CSSProperties>;
