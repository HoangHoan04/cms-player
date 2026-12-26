import { useEffect, useState } from "react";
import { getPlatform, type DesktopSettings } from "../../platform";
import { ActionNote } from "./ActionNote";
import { useAction } from "./useAction";

const DEFAULT_RESTART_AT = "04:00";

type SwitchKey = {
  [K in keyof DesktopSettings]: DesktopSettings[K] extends boolean ? K : never;
}[keyof DesktopSettings];

const SWITCHES: { key: SwitchKey; name: string; hint: string }[] = [
  {
    key: "kiosk",
    name: "Khoá toàn màn hình",
    hint: "Không cho thoát ra màn hình nền",
  },
  {
    key: "autoStart",
    name: "Mở cùng máy",
    hint: "Tự chạy khi máy bật hoặc khởi động lại",
  },
  {
    key: "hideCursor",
    name: "Ẩn con trỏ chuột",
    hint: "Con trỏ không hiện trên nội dung",
  },
  {
    key: "allowExitShortcut",
    name: "Phím thoát khẩn",
    hint: "Ctrl + Alt + Shift + Q đóng ứng dụng",
  },
  {
    key: "allowSystemPower",
    name: "Cho phép tắt máy từ xa",
    hint: "Trang quản trị được khởi động lại hoặc tắt máy này",
  },
];

/** Tuỳ chọn riêng của bản Windows và Linux */
export function ComputerTab() {
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const { busy, result, run } = useAction();

  useEffect(() => {
    void getPlatform().getDesktopSettings?.().then(setSettings);
  }, []);

  if (!settings) return null;
  const set = (patch: Partial<DesktopSettings>) =>
    setSettings({ ...settings, ...patch });

  const save = async () => {
    await getPlatform().saveDesktopSettings?.(settings);
    await getPlatform().restartApp();
  };

  return (
    <div className="settings-body">
      {SWITCHES.map((s) => (
        <div key={s.key} className="row">
          <div className="row-text">
            <p>{s.name}</p>
            <small>{s.hint}</small>
          </div>
          <Switch
            label={s.name}
            checked={settings[s.key]}
            onChange={(on) => set({ [s.key]: on })}
          />
        </div>
      ))}
      <div className="row">
        <div className="row-text">
          <p>Khởi động lại mỗi ngày</p>
          <small>Giữ máy chạy ổn định, chọn giờ vắng khách</small>
        </div>
        {settings.dailyRestartAt && (
          <label className="field">
            <input
              type="time"
              required
              aria-label="Giờ khởi động lại"
              value={settings.dailyRestartAt}
              onChange={(e) =>
                e.target.value && set({ dailyRestartAt: e.target.value })
              }
            />
          </label>
        )}
        <Switch
          label="Khởi động lại mỗi ngày"
          checked={!!settings.dailyRestartAt}
          onChange={(on) =>
            set({ dailyRestartAt: on ? DEFAULT_RESTART_AT : null })
          }
        />
      </div>
      <div className="settings-foot">
        <ActionNote result={result} />
        <button
          type="button"
          disabled={busy}
          className="btn btn-primary"
          onClick={() =>
            void run(save, "Đã lưu, đang khởi động lại", "Không lưu được")
          }
        >
          Lưu và khởi động lại
        </button>
      </div>
    </div>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  );
}
