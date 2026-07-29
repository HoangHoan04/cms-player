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

export function getAppVolume(): number {
  return currentVolume;
}

export function setAppVolume(percent: number) {
  currentVolume = clampPercent(percent);
  localStorage.setItem(STORAGE_KEY, String(currentVolume));
  applyToAll();
}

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
