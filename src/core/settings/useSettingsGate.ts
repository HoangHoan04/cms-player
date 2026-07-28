import { useEffect, useRef, useState } from "react";

const CORNER_RATIO = 0.15;
const REQUIRED_TAPS = 5;
const TAP_WINDOW_MS = 3000;

declare global {
  interface Window {
    /** Lớp native gọi hàm này khi người dùng bấm tổ hợp mở cấu hình trên điều khiển TV. */
    __cmsOpenSettings?: () => void;
  }
}

/**
 * Màn hình cấu hình phải giấu khỏi người xem nhưng kỹ thuật viên vẫn mở được ở
 * hiện trường: bàn phím dùng Ctrl+Alt+Shift+S, màn cảm ứng và chuột dùng 5 lần
 * chạm vào góc trên bên trái, điều khiển TV thì lớp native gọi vào.
 */
export function useSettingsGate() {
  const [isOpen, setIsOpen] = useState(false);
  const tapsRef = useRef<number[]>([]);

  useEffect(() => {
    const open = () => setIsOpen(true);

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.ctrlKey &&
        event.altKey &&
        event.shiftKey &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        open();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const inCorner =
        event.clientX < window.innerWidth * CORNER_RATIO &&
        event.clientY < window.innerHeight * CORNER_RATIO;

      const now = Date.now();
      tapsRef.current = inCorner
        ? [...tapsRef.current, now].filter((t) => now - t < TAP_WINDOW_MS)
        : [];

      if (tapsRef.current.length >= REQUIRED_TAPS) {
        tapsRef.current = [];
        open();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    window.__cmsOpenSettings = open;

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      if (window.__cmsOpenSettings === open) delete window.__cmsOpenSettings;
    };
  }, []);

  return { isOpen, close: () => setIsOpen(false) };
}
