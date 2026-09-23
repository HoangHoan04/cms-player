import { getPlatform } from "../../platform";

const STORAGE_KEY = "signage_volume";
const DEFAULT_VOLUME = 100;

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function loadPersisted(): number {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw == null ? DEFAULT_VOLUME : clampPercent(Number(raw));
}

let currentVolume = loadPersisted();

/**
 * Kiểm tra xem nền tảng hiện tại có bắt buộc phải tắt tiếng (muted) khi tự động phát (autoplay) hay không.
 * Trên môi trường Web/trình duyệt, chính sách Autoplay Policy của browser bắt buộc video phát tự động phải muted.
 */
export function requiresMutedAutoplay(): boolean {
  return getPlatform().kind === "web";
}

function applyToElement(element: HTMLMediaElement) {
  console.log(
    `[VolumeManager] Thiết lập âm lượng: ${currentVolume}%, muted: ${currentVolume === 0}, element: ${element.tagName}`,
  );
  element.volume = currentVolume / 100;
  element.muted =
    currentVolume === 0 ||
    (requiresMutedAutoplay() && element instanceof HTMLVideoElement);
}

function applyToAll(root: ParentNode = document) {
  Array.from(root.querySelectorAll<HTMLMediaElement>("video, audio")).forEach(
    applyToElement,
  );
}

/**
 * Lấy mức âm lượng hiện tại của ứng dụng (0 - 100%).
 */
export function getAppVolume(): number {
  return currentVolume;
}

/**
 * Cập nhật mức âm lượng phát của ứng dụng (0 - 100%):
 * 1. Chuẩn hóa giá trị về khoảng [0, 100].
 * 2. Lưu mức âm lượng vào localStorage để ghi nhớ sau khi khởi động lại.
 * 3. Áp dụng ngay mức âm lượng mới cho tất cả các thẻ `<video>` và `<audio>` trên màn hình.
 *
 * @param percent Mức âm lượng từ 0 đến 100
 */
export function setAppVolume(percent: number) {
  currentVolume = clampPercent(percent);
  localStorage.setItem(STORAGE_KEY, String(currentVolume));
  applyToAll();
}

/**
 * Khởi động trình quản lý âm lượng toàn cục (Volume Manager):
 * - Áp dụng ngay âm lượng đã lưu cho các phần tử media hiện có.
 * - Sử dụng MutationObserver để tự động áp dụng âm lượng cho bất kỳ thẻ video/audio nào được render thêm vào DOM sau đó.
 *
 * @returns Hàm dọn dẹp (cleanup) ngắt observer
 */
export function startVolumeManager(): () => void {
  applyToAll();

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      Array.from(mutation.addedNodes).forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        if (node instanceof HTMLMediaElement) applyToElement(node);
        else applyToAll(node);
      });
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
