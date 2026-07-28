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
 * Trình duyệt chỉ cho tự phát video khi đã tắt tiếng. Vỏ native tắt được ràng
 * buộc đó nên video trên Electron/Android phát có tiếng ngay từ đầu.
 */
export function requiresMutedAutoplay(): boolean {
  return getPlatform().kind === "web";
}

function applyToElement(element: HTMLMediaElement) {
  element.volume = currentVolume / 100;
  element.muted =
    currentVolume === 0 ||
    (requiresMutedAutoplay() && element instanceof HTMLVideoElement);
}

function applyToAll(root: ParentNode = document) {
  root
    .querySelectorAll<HTMLMediaElement>("video, audio")
    .forEach(applyToElement);
}

export function getAppVolume(): number {
  return currentVolume;
}

export function setAppVolume(percent: number) {
  currentVolume = clampPercent(percent);
  localStorage.setItem(STORAGE_KEY, String(currentVolume));
  applyToAll();
}

/** Giữ mọi thẻ media mới tạo luôn đúng mức âm lượng đang đặt. */
export function startVolumeManager(): () => void {
  applyToAll();

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node instanceof HTMLMediaElement) applyToElement(node);
        else applyToAll(node);
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
