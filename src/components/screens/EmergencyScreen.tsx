import { TriangleAlert } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ensureMediaSynced } from "../../core/sync/mediaSync";
import type { ResolvedEmergency } from "../../types/domain";
import { EFileType } from "../../types/enums";

/** Dài hơn mức này thì dùng cỡ chữ nhỏ hơn để không tràn màn hình */
const LONG_MESSAGE = 110;
const TICKER_PX_PER_SEC = 160;

export function EmergencyScreen({
  emergency,
}: {
  emergency: ResolvedEmergency;
}) {
  const { media, message } = emergency;
  const mediaUrl = useMediaUrl(media);
  const isVideo =
    media?.fileType === EFileType.VIDEO || media?.fileType === EFileType.STREAM;

  if (!mediaUrl) {
    return (
      <main role="alert" className="emergency">
        <div className="emergency-text">
          <p>
            <TriangleAlert className="icon" />
            Thông báo khẩn cấp
          </p>
          <h1 className={(message?.length ?? 0) > LONG_MESSAGE ? "long" : ""}>
            {message || "Vui lòng làm theo hướng dẫn của nhân viên."}
          </h1>
        </div>
      </main>
    );
  }

  return (
    <main role="alert" className="emergency">
      {isVideo ? (
        <video
          src={mediaUrl}
          autoPlay
          muted
          loop
          playsInline
          className="emergency-media"
        />
      ) : (
        <img
          src={mediaUrl}
          alt="Hình thông báo khẩn cấp"
          className="emergency-media"
        />
      )}
      {message && (
        <div className="emergency-bar">
          <TriangleAlert className="icon" />
          <Ticker key={message} text={message} />
        </div>
      )}
    </main>
  );
}

/** Đường dẫn media đã tải về máy, null khi chưa có hoặc tải lỗi */
function useMediaUrl(media: ResolvedEmergency["media"]) {
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(
    null,
  );

  useEffect(() => {
    if (!media) return;
    let cancelled = false;
    ensureMediaSynced(media)
      .then((url) => {
        if (!cancelled) setLoaded({ id: media.id, url });
      })
      .catch((err) =>
        console.error("[EmergencyScreen] Lỗi tải media khẩn cấp:", err),
      );
    return () => {
      cancelled = true;
    };
    // Chỉ tải lại khi đổi media, máy chủ gửi object mới ở mỗi lần đồng bộ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media?.id]);

  return media && loaded?.id === media.id ? loaded.url : null;
}

/** Vừa một dòng thì đứng yên cho dễ đọc, dài hơn mới chạy ngang */
function Ticker({ text }: { text: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<CSSProperties>();

  useLayoutEffect(() => {
    const measure = () => {
      const track = trackRef.current;
      const line = track?.firstElementChild as HTMLElement | null;
      if (!track || !line) return;
      const box = track.clientWidth;
      const width = line.offsetWidth;
      setMotion(
        width > box
          ? ({
              "--from": `${box}px`,
              animation: `ticker ${(width + box) / TICKER_PX_PER_SEC}s linear infinite`,
            } as CSSProperties)
          : undefined,
      );
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <div ref={trackRef} className="emergency-track">
      <span style={motion}>{text}</span>
    </div>
  );
}
