interface EmptyContentScreenProps {
  logoUrl?: string;
  title?: string;
  subtitle?: string;
  accentColor?: string;
}

export function EmptyContentScreen({
  logoUrl,
  title = "Không có nội dung để phát",
  subtitle = "Thiết bị đã kết nối. Hãy thêm lịch phát trên hệ thống CMS.",
  accentColor = "#4f8cff",
}: EmptyContentScreenProps) {
  return (
    <div style={styles.container}>
      <style>{keyframes}</style>
      <div style={{ ...styles.orb, background: accentColor }} />

      <div style={styles.content}>
        {logoUrl && <img src={logoUrl} alt="logo" style={styles.logo} />}

        <div style={styles.iconWrap(accentColor)}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
            <rect
              x="3"
              y="5"
              width="18"
              height="14"
              rx="2"
              stroke={accentColor}
              strokeWidth="1.6"
            />
            <path
              d="M8 10h8M8 14h5"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <h1 style={styles.title}>{title}</h1>
        <p style={styles.subtitle}>{subtitle}</p>
      </div>
    </div>
  );
}

const keyframes = `
@keyframes drift { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(30px,20px) scale(1.05) } }
@keyframes fadeUp { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: translateY(0) } }
@keyframes softPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(79,140,255,0.25) } 50% { box-shadow: 0 0 0 16px rgba(79,140,255,0) } }
`;

const styles = {
  container: {
    position: "relative" as const,
    height: "100vh",
    width: "100vw",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(160deg, #0d0f14 0%, #05060a 100%)",
    fontFamily: "'Inter', system-ui, sans-serif",
  },
  orb: {
    position: "absolute" as const,
    width: 360,
    height: 360,
    borderRadius: "50%",
    filter: "blur(110px)",
    opacity: 0.18,
    animation: "drift 9s ease-in-out infinite",
  },
  content: {
    position: "relative" as const,
    zIndex: 1,
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    textAlign: "center" as const,
    animation: "fadeUp .6s ease-out",
    padding: "0 40px",
  },
  logo: {
    width: 64,
    height: 64,
    objectFit: "contain" as const,
    marginBottom: 24,
    opacity: 0.85,
  },
  iconWrap: (accent: string): React.CSSProperties => ({
    width: 88,
    height: 88,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255,255,255,0.04)",
    border: `1px solid ${accent}33`,
    marginBottom: 28,
    animation: "softPulse 2.4s ease-in-out infinite",
  }),
  title: {
    color: "#fff",
    fontSize: 26,
    fontWeight: 600,
    margin: 0,
  },
  subtitle: {
    color: "rgba(255,255,255,0.4)",
    fontSize: 15,
    marginTop: 10,
    maxWidth: 420,
    lineHeight: 1.5,
  },
};
