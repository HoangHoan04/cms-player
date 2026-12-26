import { CircleAlert, Delete } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  getRuntimeConfig,
  saveRuntimeConfigOverride,
} from "../../core/config/runtimeConfig";
import { StatusScreen, StatusText } from "../ui/StatusScreen";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const WRONG_MS = 1500;
const NEW_PIN_LENGTH = 6;

/**
 * Bàn phím số, dùng được bằng chạm, chuột, bàn phím và điều khiển TV.
 * Máy chưa có mã PIN thì người lắp đặt đặt mã mới: nhập một lần, rồi nhập lại để xác nhận.
 */
export function PinScreen({
  onUnlock,
  onClose,
}: {
  onUnlock: () => void;
  onClose: () => void;
}) {
  const [creating] = useState(() => !getRuntimeConfig().settingsPin);
  const [secret, setSecret] = useState(getRuntimeConfig().settingsPin);
  const [pin, setPin] = useState("");
  const length = secret.length || NEW_PIN_LENGTH;
  const full = pin.length === length;
  const choosing = !secret;
  const wrong = !choosing && full && pin !== secret;

  useEffect(() => {
    if (!full) return;
    if (!choosing && !wrong) {
      if (creating) saveRuntimeConfigOverride({ settingsPin: secret });
      onUnlock();
      return;
    }
    const timer = setTimeout(
      () => {
        setPin("");
        if (choosing) setSecret(pin);
        // Xác nhận sai thì chọn lại từ đầu, vì có thể đã gõ nhầm ở lần nhập trước
        else if (creating) setSecret("");
      },
      choosing ? 250 : WRONG_MS,
    );
    return () => clearTimeout(timer);
  }, [pin, secret, full, choosing, creating, wrong, onUnlock]);

  const press = useCallback(
    (key: string) =>
      setPin((prev) => (prev.length >= length ? key : prev + key)),
    [length],
  );
  const erase = useCallback(() => setPin((prev) => prev.slice(0, -1)), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Backspace") erase();
      else if (event.key === "Escape") onClose();
      // Phím cách và Enter dùng để bấm nút đang chọn
      else if ((creating ? /^\d$/ : /^\S$/).test(event.key)) press(event.key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [press, erase, onClose, creating]);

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
          title={
            choosing
              ? "Đặt mã PIN kỹ thuật"
              : creating
                ? "Nhập lại mã PIN"
                : "Nhập mã PIN kỹ thuật"
          }
          text={
            creating
              ? `Máy này chưa có mã PIN. Chọn ${NEW_PIN_LENGTH} số và ghi lại, lần sau mở cài đặt sẽ cần mã này.`
              : "Cài đặt thiết bị chỉ dành cho người lắp đặt. Màn hình vẫn phát tiếp sau khi bạn đóng trang này."
          }
        >
          {wrong && (
            <p role="alert" className="note tone-bad">
              <CircleAlert className="icon" />
              {creating
                ? "Hai lần nhập không khớp, hãy chọn lại"
                : "Mã PIN không đúng, hãy thử lại"}
            </p>
          )}
        </StatusText>
        <div className="pin-pad">
          <div
            role="img"
            aria-label={`Đã nhập ${pin.length} trên ${length} số`}
            className={wrong ? "pin-dots wrong" : "pin-dots"}
          >
            {Array.from({ length }, (_, i) => (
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
