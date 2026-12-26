import { useEffect, useState, type FormEvent } from "react";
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
import { countPendingOutbox } from "../../core/offline/outbox";
import { getPlatform } from "../../platform";
import { ActionNote } from "./ActionNote";
import { useAction } from "./useAction";

const PLATFORM_NAMES: Record<string, string> = {
  web: "Trình duyệt",
  android: "Android",
  electron: "Máy tính",
};

export function ConnectionTab() {
  const config = getRuntimeConfig();
  const platform = getPlatform();
  const [apiBaseUrl, setApiBaseUrl] = useState(config.apiBaseUrl);
  const [deviceName, setDeviceName] = useState(config.deviceName ?? "");
  const [pending, setPending] = useState<number>();
  const { busy, result, run } = useAction();

  useEffect(() => {
    void countPendingOutbox().then(setPending);
  }, []);

  const save = async () => {
    const previousUrl = config.apiBaseUrl;
    saveRuntimeConfigOverride({ apiBaseUrl, deviceName });
    const resolvedUrl = getApiBaseUrl();
    if (!isSameApiBaseUrl(previousUrl, apiBaseUrl)) clearStoredCredentials();
    await platform.saveRuntimeConfig?.({
      apiBaseUrl: resolvedUrl,
      deviceName: deviceName.trim() || undefined,
    });
    await platform.setApiBaseUrl?.(resolvedUrl);
    await platform.restartApp();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(save, "Đã lưu, đang khởi động lại", "Không lưu được");
  };

  const facts = [
    {
      label: "Trạng thái",
      value: getStoredCredentials()?.deviceId ? "Đã ghép nối" : "Chưa ghép nối",
    },
    {
      label: "Nền tảng",
      value: PLATFORM_NAMES[platform.kind] ?? platform.kind,
    },
    { label: "Phiên bản", value: platform.getAppVersion() },
    {
      label: "Chờ gửi",
      value: pending === undefined ? "Đang đếm" : `${pending} bản ghi`,
    },
  ];

  return (
    <form className="settings-body" onSubmit={onSubmit}>
      <dl className="facts">
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <label className="field">
        <span>Địa chỉ máy chủ</span>
        <input
          autoFocus
          required
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          value={apiBaseUrl}
          placeholder="https://api.ten-ban.com/api"
          onChange={(e) => setApiBaseUrl(e.target.value)}
        />
        <small>
          Nên dùng https. Có thể bỏ phần /api, ứng dụng tự thêm. Đổi máy chủ sẽ
          huỷ ghép nối và hiện mã mới.
        </small>
      </label>
      <label className="field">
        <span>Tên thiết bị</span>
        <input
          value={deviceName}
          placeholder="Sảnh tầng 1, màn hình trái"
          onChange={(e) => setDeviceName(e.target.value)}
        />
        <small>Ghi chú tại chỗ để dễ nhận ra máy</small>
      </label>
      <div className="settings-foot">
        <ActionNote result={result} />
        <button type="submit" disabled={busy} className="btn btn-primary">
          Lưu và khởi động lại
        </button>
      </div>
    </form>
  );
}
