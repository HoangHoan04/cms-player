import type { LucideIcon } from "lucide-react";
import { ProgressBar } from "./StatusScreen";

/** Thẻ báo nhỏ ở góc dưới bên phải, không che nội dung đang phát */
export function Toast({
  icon: Icon,
  title,
  text,
  percent,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  percent?: number;
}) {
  return (
    <div role="status" className="toast">
      <Icon className="icon" />
      <div>
        <p>{title}</p>
        <small>{text}</small>
        {percent !== undefined && <ProgressBar percent={percent} />}
      </div>
    </div>
  );
}
