import { useEffect, useState } from "react";
import { ensureMediaSynced } from "../../core/sync/mediaSync";
import type { ResolvedEmergency } from "../../types/domain";

interface EmergencyScreenProps {
  emergency: ResolvedEmergency;
}

export function EmergencyScreen({ emergency }: EmergencyScreenProps) {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!emergency.media);

  useEffect(() => {
    if (!emergency.media) {
      setMediaUrl(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    ensureMediaSynced(emergency.media)
      .then((url) => {
        if (!cancelled) {
          setMediaUrl(url);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("[EmergencyScreen] Lỗi load media khẩn cấp:", err);
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [emergency.media?.id]);

  const showMedia = mediaUrl && !loading;
  const isVideo =
    emergency.media?.fileType === "VIDEO" ||
    emergency.media?.fileType === "STREAM";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "#000",
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        zIndex: 9998,
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Background/Media Content */}
      {showMedia ? (
        isVideo ? (
          <video
            src={mediaUrl!}
            autoPlay
            muted
            loop
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : (
          <img
            src={mediaUrl!}
            alt="Emergency Broadcast"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        )
      ) : (
        // Fallback red screen while loading or if no media is selected
        <div
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: "#b00020",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            textAlign: "center",
          }}
        >
          {!emergency.media && (
            <div style={{ fontSize: "5rem", marginBottom: 20 }}>⚠️</div>
          )}
          <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: "1px" }}>
            {emergency.message ? "THÔNG BÁO KHẨN CẤP" : "ĐANG TẢI THÔNG BÁO KHẨN CẤP..."}
          </div>
        </div>
      )}

      {/* Message Text Banner (Overlay) */}
      {emergency.message ? (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: "rgba(176, 0, 32, 0.95)",
            borderTop: "3px solid #ffeb3b",
            color: "#fff",
            padding: "20px 0",
            fontSize: 28,
            fontWeight: "bold",
            overflow: "hidden",
            whiteSpace: "nowrap",
            boxShadow: "0 -10px 30px rgba(0,0,0,0.5)",
          }}
        >
          {/* Inject style for marquee animation if it doesn't exist */}
          <style>{`
            @keyframes emergency-marquee {
              0% { transform: translate3d(100%, 0, 0); }
              100% { transform: translate3d(-100%, 0, 0); }
            }
            .emergency-marquee-text {
              display: inline-block;
              padding-left: 100%;
              animation: emergency-marquee 20s linear infinite;
            }
          `}</style>
          <div className="emergency-marquee-text">
            {emergency.message}
          </div>
        </div>
      ) : null}
    </div>
  );
}
