import Hls from "hls.js";
import {
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

const BLACK_POSTER =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQABAf8C5Z8AAAAASUVORK5CYII=";

export function recycleMediaEl(el: HTMLMediaElement | null) {
  if (!el) return;
  try {
    el.pause();
    el.removeAttribute("src");
    el.load();
  } catch {
    /* ignore */
  }
}

export function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(url);
}

function bindSource(video: HTMLVideoElement, url: string): () => void {
  const nativeHls = video.canPlayType("application/vnd.apple.mpegurl");
  if (isHlsUrl(url) && Hls.isSupported() && !nativeHls) {
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
    });
    hls.loadSource(url);
    hls.attachMedia(video);
    return () => {
      hls.destroy();
      recycleMediaEl(video);
    };
  }
  video.src = url;
  return () => recycleMediaEl(video);
}

interface DualVideoProps {
  currentUrl: string;
  nextUrl: string | null;
  loop: boolean;
  muted: boolean;
  visible: boolean;
  onPlaying: () => void;
  onEnded: () => void;
  onError: (el: HTMLVideoElement, code?: number) => void;
  onTimeUpdate: (t: number) => void;
  className?: string;
}

export function DualVideo({
  currentUrl,
  nextUrl,
  loop,
  muted,
  visible,
  onPlaying,
  onEnded,
  onError,
  onTimeUpdate,
  className,
}: DualVideoProps) {
  const aRef = useRef<HTMLVideoElement>(null);
  const bRef = useRef<HTMLVideoElement>(null);
  const refs: [RefObject<HTMLVideoElement | null>, RefObject<HTMLVideoElement | null>] =
    [aRef, bRef];
  const [active, setActive] = useState<0 | 1>(0);
  const urlsRef = useRef<[string, string]>(["", ""]);
  const unbindRef = useRef<[() => void, () => void]>([() => undefined, () => undefined]);
  const activeRef = useRef(active);
  activeRef.current = active;

  function assign(slot: 0 | 1, url: string, play: boolean) {
    const el = refs[slot].current;
    if (!el || !url) return;

    if (urlsRef.current[slot] === url) {
      if (play) void el.play().catch(() => undefined);
      return;
    }

    unbindRef.current[slot]();
    urlsRef.current[slot] = url;
    unbindRef.current[slot] = bindSource(el, url);

    if (play) {
      void el.play().catch(() => undefined);
      return;
    }

    el.preload = "auto";
    const wasMuted = el.muted;
    el.muted = true;
    void el
      .play()
      .then(() => {
        el.pause();
        if (Number.isFinite(el.currentTime)) el.currentTime = 0;
        el.muted = wasMuted;
      })
      .catch(() => {
        el.muted = wasMuted;
      });
  }

  useEffect(() => {
    const current = activeRef.current;
    const other = (current === 0 ? 1 : 0) as 0 | 1;
    if (urlsRef.current[other] === currentUrl) {
      setActive(other);
      assign(other, currentUrl, true);
      return;
    }
    assign(current, currentUrl, true);
  }, [currentUrl]);

  useEffect(() => {
    if (loop || !nextUrl) return;
    const other = (active === 0 ? 1 : 0) as 0 | 1;
    assign(other, nextUrl, false);
  }, [nextUrl, active, currentUrl, loop]);

  useEffect(() => {
    return () => {
      unbindRef.current[0]();
      unbindRef.current[1]();
    };
  }, []);

  return (
    <>
      {([0, 1] as const).map((slot) => (
        <video
          key={slot}
          ref={refs[slot]}
          poster={BLACK_POSTER}
          muted={muted}
          loop={loop && slot === active}
          playsInline
          controls={false}
          disablePictureInPicture
          preload="auto"
          onTimeUpdate={(e) => {
            if (slot !== active) return;
            const t = e.currentTarget.currentTime;
            if (Number.isFinite(t)) onTimeUpdate(t);
          }}
          onLoadedData={(e) => {
            if (slot === active) void e.currentTarget.play().catch(() => undefined);
          }}
          onPlaying={() => {
            if (slot === active) onPlaying();
          }}
          onCanPlay={() => {
            if (slot === active) onPlaying();
          }}
          onEnded={() => {
            if (slot === active) onEnded();
          }}
          onError={(e) => {
            if (slot !== active) return;
            onError(e.currentTarget, e.currentTarget.error?.code);
          }}
          className={className}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            opacity: visible && slot === active ? 1 : 0,
            zIndex: slot === active ? 1 : 0,
          }}
        />
      ))}
    </>
  );
}
