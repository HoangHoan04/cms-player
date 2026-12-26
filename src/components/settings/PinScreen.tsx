import { CircleAlert, Delete } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getRuntimeConfig } from "../../core/config/runtimeConfig";
import { StatusScreen, StatusText } from "../ui/StatusScreen";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const WRONG_MS = 1500;

/** Bàn phím số, dùng được bằng chạm, chuột, bàn phím và điều khiển TV */
export function PinScreen({
  onUnlock,
  onClose,
}: {
  onUnlock: () => void;
  onClose: () => void;
}) {
  const secret = getRuntimeConfig().settingsPin;
  const [pin, setPin] = useState("");
  const wrong = pin.length === secret.length && pin !== secret;

  useEffect(() => {
    if (pin === secret) onUnlock();
    if (!wrong) return;
    const timer = setTimeout(() => setPin(""), WRONG_MS);
    return () => clearTimeout(timer);
  }, [pin, secret, wrong, onUnlock]);

  const press = useCallback(
    (key: string) =>
      setPin((prev) => (prev.length >= secret.length ? key : prev + key)),
    [secret.length],
  );
  const erase = useCallback(() => setPin((prev) => prev.slice(0, -1)), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Backspace") erase();
      else if (event.key === "Escape") onClose();
      // Phím cách và Enter dùng để bấm nút đang chọn
      else if (event.key.length === 1 && event.key !== " ") press(event.key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [press, erase, onClose]);

  const digit = (key: string) => (
    <button
      key={key}
      type="button"
      autoFocus={key === "5"}
      className="btn"
      onClick={() => press(key)}
    >
      {key}
    </button>
  );

  return (
    <StatusScreen>
      <div className="pin">
        <StatusText
          title="Nhập mã PIN kỹ thuật"
          text="Cài đặt thiết bị chỉ dành cho người lắp đặt. Màn hình vẫn phát tiếp sau khi bạn đóng trang này."
        >
          {wrong && (
            <p role="alert" className="note tone-bad">
              <CircleAlert className="icon" />
              Mã PIN không đúng, hãy thử lại
            </p>
          )}
        </StatusText>
        <div className="pin-pad">
          <div
            role="img"
            aria-label={`Đã nhập ${pin.length} trên ${secret.length} số`}
            className={wrong ? "pin-dots wrong" : "pin-dots"}
          >
            {Array.from({ length: secret.length }, (_, i) => (
              <span key={i} className={i < pin.length ? "on" : ""} />
            ))}
          </div>
          <div className="pin-keys">
            {KEYS.map(digit)}
            <button
              type="button"
              className="btn btn-outline"
              onClick={onClose}
            >
              Đóng
            </button>
            {digit("0")}
            <button
              type="button"
              aria-label="Xoá"
              className="btn btn-outline"
              onClick={erase}
            >
              <Delete className="icon" />
            </button>
          </div>
        </div>
      </div>
    </StatusScreen>
  );
}
