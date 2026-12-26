import { useCallback, useEffect, useRef, useState } from "react";

const CORNER_RATIO = 0.15;
const REQUIRED_TAPS = 5;
const TAP_WINDOW_MS = 3000;

declare global {
  interface Window {
    __cmsOpenSettings?: () => void;
  }
}

/**
 * Hook quản lý việc mở màn hình Cài đặt bí mật (Settings Screen):
 * Cung cấp 2 cách để mở giao diện cài đặt kỹ thuật viên:
 * 1. Phím tắt: Tổ hợp phím `Ctrl + Alt + Shift + S`.
 * 2. Cảm ứng: Chạm liên tục 5 lần vào góc trên bên trái màn hình trong vòng 3 giây.
 * 3. Cung cấp hàm toàn cục `window.__cmsOpenSettings()` để gọi mở từ console nếu cần.
 *
 * @returns { isOpen, open, close } Trạng thái mở, hàm mở và hàm đóng màn hình cài đặt
 */
export function useSettingsGate() {
  const [isOpen, setIsOpen] = useState(false);
  const tapsRef = useRef<number[]>([]);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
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
  }, [open]);

  return { isOpen, open, close };
}
