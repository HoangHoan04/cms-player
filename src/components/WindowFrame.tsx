import { Maximize, Settings } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { getRuntimeConfig } from "../core/config/runtimeConfig";
import { getPlatform } from "../platform";
import { LogoMark } from "./ui/Logo";

interface ControlsOverlay extends EventTarget {
  visible: boolean;
  getTitlebarAreaRect(): DOMRect;
}

const overlay = (navigator as { windowControlsOverlay?: ControlsOverlay })
  .windowControlsOverlay;

/**
 * Bản máy tính chạy dạng cửa sổ thì tự vẽ thanh tiêu đề, hệ điều hành chỉ vẽ ba nút cửa sổ.
 * Toàn màn hình, Android và trình duyệt thì không có thanh này.
 */
export function WindowFrame({
  status,
  connected,
  onOpenSettings,
  children,
}: {
  status: string;
  connected: boolean;
  onOpenSettings: () => void;
  children: ReactNode;
}) {
  const [width, setWidth] = useState(readWidth);

  useEffect(() => {
    const update = () => setWidth(readWidth());
    overlay?.addEventListener("geometrychange", update);
    return () => overlay?.removeEventListener("geometrychange", update);
  }, []);

  const { toggleFullscreen } = getPlatform();

  return (
    <div className="frame">
      {width > 0 && (
        <header className="titlebar" style={{ width }}>
          <LogoMark />
          <strong>Ledio Player</strong>
          {getRuntimeConfig().deviceName}
          <span className={connected ? "dot" : "dot dot-warn"} />
          {status}
          <button type="button" aria-label="Mở cài đặt" onClick={onOpenSettings}>
            <Settings className="icon" />
          </button>
          <button
            type="button"
            aria-label="Toàn màn hình, bấm F11 để thoát"
            title="Toàn màn hình (F11)"
            onClick={() => void toggleFullscreen?.()}
          >
            <Maximize className="icon" />
          </button>
        </header>
      )}
      <div className="frame-body">{children}</div>
    </div>
  );
}

/** Bề ngang còn trống cạnh ba nút cửa sổ, 0 khi không có thanh tiêu đề */
function readWidth() {
  if (getPlatform().kind !== "electron" || !overlay?.visible) return 0;
  const { x, width } = overlay.getTitlebarAreaRect();
  return x + width;
}
