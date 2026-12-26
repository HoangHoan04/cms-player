import { RefreshCw, TimerOff } from "lucide-react";
import { useEffect, useState } from "react";
import {
  SETTINGS_HINT,
  StatusScreen,
  StatusText,
  Steps,
} from "../ui/StatusScreen";

const DEFAULT_TTL_SEC = 300;

const clock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export function PairingScreen({
  code,
  ttlSec,
  isExpired,
  onResend,
}: {
  code: string;
  ttlSec: number;
  isExpired: boolean;
  onResend: () => void;
}) {
  const ttl = Number(ttlSec) || DEFAULT_TTL_SEC;
  const secondsLeft = useCountdown(code, ttl);

  if (isExpired || secondsLeft <= 0) {
    return (
      <StatusScreen note={SETTINGS_HINT}>
        <StatusText
          icon={TimerOff}
          tone="warn"
          title="Mã ghép nối đã hết hạn"
          text={`Mã chỉ dùng được trong ${Math.round(ttl / 60)} phút. Lấy mã mới rồi nhập lại trên trang quản trị.`}
        >
          <button
            type="button"
            autoFocus
            className="btn btn-primary"
            onClick={onResend}
          >
            <RefreshCw className="icon" />
            Lấy mã mới
          </button>
        </StatusText>
      </StatusScreen>
    );
  }

  return (
    <StatusScreen note={SETTINGS_HINT}>
      <h1 className="title">Ghép nối màn hình này</h1>
      <div
        role="img"
        aria-label={`Mã ghép nối ${code}`}
        className="pair-code"
      >
        {code.split("").map((char, i) => (
          <span key={i}>{char}</span>
        ))}
      </div>
      <div className="pair-info">
        <Steps
          items={[
            "Mở trang quản trị Ledio trên máy tính hoặc điện thoại",
            <>
              Vào <strong>Màn hình</strong>, chọn{" "}
              <strong>Kết nối thiết bị</strong>
            </>,
            `Nhập ${code.length} chữ số đang hiện ở đây`,
          ]}
        />
        <div className="pair-timer">
          <p>Mã hết hạn sau</p>
          <time>{clock(secondsLeft)}</time>
        </div>
      </div>
    </StatusScreen>
  );
}

/** Đếm theo đồng hồ thật, không lệch khi máy bị treo hoặc trình duyệt giảm nhịp hẹn giờ */
function useCountdown(code: string, ttlSec: number) {
  const [state, setState] = useState({ code: "", left: ttlSec });

  useEffect(() => {
    const endsAt = Date.now() + ttlSec * 1000;
    const tick = () =>
      setState({
        code,
        left: Math.max(0, Math.round((endsAt - Date.now()) / 1000)),
      });
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [code, ttlSec]);

  return state.code === code ? state.left : ttlSec;
}
