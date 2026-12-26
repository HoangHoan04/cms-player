import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { getRuntimeConfig } from "../../core/config/runtimeConfig";
import { getPlatform } from "../../platform";
import { Logo } from "./Logo";

export const SETTINGS_HINT =
  "Mở cài đặt: Ctrl + Alt + Shift + S, hoặc chạm 5 lần góc trên bên trái";

const LINK_STATES = {
  ok: { dot: "", text: "Đã kết nối" },
  warn: { dot: "dot-warn", text: "Đang thử lại" },
  bad: { dot: "dot-bad", text: "Mất kết nối" },
};
export type LinkState = keyof typeof LINK_STATES;

/** Khung chung của các trang trạng thái: logo, nội dung, dòng thông tin thiết bị ở đáy */
export function StatusScreen({
  link,
  note,
  children,
}: {
  link?: LinkState;
  /** Thay cho tên thiết bị ở đáy trang */
  note?: string;
  children: ReactNode;
}) {
  const state = link && LINK_STATES[link];
  return (
    <main className="screen">
      <div>
        <Logo />
      </div>
      <div className="screen-body">{children}</div>
      <footer className="screen-foot">
        {state && (
          <span className="foot-status">
            <span className={`dot ${state.dot}`} />
            {state.text}
          </span>
        )}
        <span>{note ?? getRuntimeConfig().deviceName}</span>
        <span>Phiên bản {getPlatform().getAppVersion()}</span>
      </footer>
    </main>
  );
}

export type Tone = "accent" | "ok" | "warn" | "bad" | "muted";

export function StatusText({
  icon: Icon,
  tone = "accent",
  spinning,
  title,
  text,
  children,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  spinning?: boolean;
  title: string;
  text: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="stack">
      {Icon && (
        <Icon className={`icon tone-${tone} ${spinning ? "spin" : ""}`} />
      )}
      <h1 className="title">{title}</h1>
      <p className="lead">{text}</p>
      {children}
    </div>
  );
}

/** Thanh tiến độ, không có `percent` thì chạy lặp để báo đang làm việc */
export function ProgressBar({ percent }: { percent?: number }) {
  const known = percent !== undefined;
  return (
    <div
      role="progressbar"
      aria-valuenow={known ? Math.round(percent) : undefined}
      className={known ? "bar" : "bar bar-loop"}
    >
      <span style={known ? { width: `${percent}%` } : undefined} />
    </div>
  );
}

export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="steps">
      {items.map((item, i) => (
        <li key={i}>
          <span>{i + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}
