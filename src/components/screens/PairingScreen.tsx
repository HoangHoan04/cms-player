import { useEffect, useState } from "react";

export function PairingScreen({
  code,
  ttlSec,
  isExpired,
  onResend,
  settingsOverlay,
}: {
  code: string;
  ttlSec: number;
  isExpired: boolean;
  onResend: () => void;
  settingsOverlay: React.ReactNode;
}) {
  const initialTtl = Number(ttlSec) || 300;
  const [secondsLeft, setSecondsLeft] = useState<number>(initialTtl);

  useEffect(() => {
    setSecondsLeft(Number(ttlSec) || 300);
  }, [code, ttlSec]);

  useEffect(() => {
    if (isExpired || secondsLeft <= 0) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [code, isExpired]);

  const showExpired = isExpired || secondsLeft <= 0;
  const codeCharacters = code.toString().split("");

  const formatTime = (totalSeconds: number) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  };

  return (
    <>
      <div
        className="pairing-screen"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          color: "#fff",
          background: "radial-gradient(circle at center, #1e1e24 0%, #111115 100%)",
          padding: 24,
          textAlign: "center",
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <style>{`
          @keyframes pulse-glow {
            0%, 100% { box-shadow: 0 0 10px rgba(239, 68, 68, 0.2); }
            50% { box-shadow: 0 0 25px rgba(239, 68, 68, 0.5); }
          }
          @keyframes text-glow {
            0%, 100% { opacity: 0.8; }
            50% { opacity: 1; text-shadow: 0 0 8px rgba(255,255,255,0.4); }
          }
          .resend-btn:hover {
            background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%) !important;
            transform: translateY(-2px);
            box-shadow: 0 4px 15px rgba(99, 102, 241, 0.4) !important;
          }
          .resend-btn:active {
            transform: translateY(0);
          }
        `}</style>

        <div
          style={{
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: "0.5px",
            marginBottom: 8,
            color: "#e4e4e7",
          }}
        >
          Ghép nối thiết bị
        </div>

        {showExpired ? (
          // Expired state UI
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              margin: "32px 0",
              animation: "pulse-glow 2s infinite",
              background: "rgba(239, 68, 68, 0.05)",
              border: "2px solid rgba(239, 68, 68, 0.3)",
              borderRadius: "16px",
              padding: "24px 40px",
              maxWidth: "400px",
            }}
          >
            <div
              style={{
                fontSize: "48px",
                marginBottom: "12px",
                color: "#ef4444",
              }}
            >
              ⚠️
            </div>
            <div
              style={{
                fontSize: "18px",
                fontWeight: 600,
                color: "#fca5a5",
                marginBottom: "8px",
              }}
            >
              Mã ghép nối đã hết hạn
            </div>
            <p
              style={{
                fontSize: "14px",
                color: "#cbd5e1",
                margin: "0 0 20px 0",
                lineHeight: "1.5",
              }}
            >
              Thời gian kết nối thiết bị đã hết hiệu lực. Vui lòng bấm nút dưới đây để nhận mã ghép nối mới.
            </p>
            <button
              onClick={onResend}
              className="resend-btn"
              style={{
                background: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
                color: "#fff",
                border: "none",
                borderRadius: "30px",
                padding: "12px 32px",
                fontSize: "15px",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.2s ease-in-out",
                boxShadow: "0 4px 10px rgba(99, 102, 241, 0.2)",
              }}
            >
              Gửi lại mã
            </button>
          </div>
        ) : (
          // Active state UI
          <>
            <div
              style={{
                display: "flex",
                gap: 12,
                margin: "24px 0",
                justifyContent: "center",
                flexWrap: "wrap",
              }}
            >
              {codeCharacters.map((char, index) => (
                <div
                  key={index}
                  style={{
                    width: 64,
                    height: 72,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "rgba(255, 255, 255, 0.06)",
                    border: "2px solid rgba(255, 255, 255, 0.15)",
                    borderRadius: 12,
                    fontSize: 36,
                    fontWeight: 700,
                    color: "#ffffff",
                    textTransform: "uppercase",
                    boxShadow: "0 4px 20px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255,255,255,0.1)",
                    textShadow: "0 0 12px rgba(255, 255, 255, 0.4)",
                  }}
                >
                  {char}
                </div>
              ))}
            </div>

            {/* Countdown text display */}
            <div
              style={{
                fontSize: 14,
                color: "#f4f4f5",
                fontWeight: 500,
                marginBottom: 20,
                background: "rgba(255, 255, 255, 0.05)",
                padding: "6px 16px",
                borderRadius: "20px",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>Mã hết hạn sau:</span>
              <span
                style={{
                  color: secondsLeft <= 30 ? "#fca5a5" : "#60a5fa",
                  fontFamily: "monospace",
                  fontSize: "16px",
                  fontWeight: 700,
                  animation: secondsLeft <= 30 ? "text-glow 1s infinite" : "none",
                }}
              >
                {formatTime(secondsLeft)}
              </span>
            </div>

            <div
              style={{
                fontSize: 15,
                color: "#a1a1aa",
                maxWidth: 360,
                lineHeight: 1.6,
                background: "rgba(255, 255, 255, 0.03)",
                padding: "12px 20px",
                borderRadius: 30,
                border: "1px solid rgba(255, 255, 255, 0.05)",
                marginBottom: 24,
              }}
            >
              Nhập mã này vào <span style={{ color: "#fff", fontWeight: 500 }}>CMS Admin</span> →{" "}
              <span style={{ color: "#fff", fontWeight: 500 }}>Thiết bị</span> →{" "}
              <span style={{ color: "#fff", fontWeight: 500 }}>Ghép nối</span>
            </div>
          </>
        )}

        <div
          style={{
            fontSize: 12,
            color: "#71717a",
            letterSpacing: "0.5px",
            backgroundColor: "#1c1c21",
            padding: "6px 12px",
            borderRadius: 6,
            border: "1px dashed rgba(255,255,255,0.1)",
          }}
        >
          Bấm{" "}
          <kbd
            style={{
              background: "#27272a",
              padding: "2px 4px",
              borderRadius: 4,
              color: "#e4e4e7",
            }}
          >
            Ctrl + Alt + Shift + S
          </kbd>{" "}
          để đổi địa chỉ server
        </div>
      </div>
      {settingsOverlay}
    </>
  );
}
