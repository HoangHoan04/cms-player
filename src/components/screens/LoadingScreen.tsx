import { useEffect, useState } from "react";

interface LoadingScreenProps {
  logoUrl?: string;
  title?: string;
  subtitle?: string;
  accentColor?: string;
}

export function LoadingScreen({
  logoUrl,
  title = "Đang tải nội dung",
  subtitle = "Vui lòng chờ trong giây lát...",
  accentColor = "#4f8cff",
}: LoadingScreenProps) {
  const [dots, setDots] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setDots((d) => (d + 1) % 4), 500);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={styles.container(accentColor)}>
      <style>{keyframes}</style>

      <div style={{ ...styles.orb, ...styles.orb1(accentColor) }} />
      <div style={{ ...styles.orb, ...styles.orb2(accentColor) }} />

      <div style={styles.content}>
        {logoUrl ? (
          <img src={logoUrl} alt="logo" style={styles.logo} />
        ) : (
          <div style={styles.logoPlaceholder(accentColor)} />
        )}

        <div style={styles.spinnerWrap}>
          <div style={styles.spinner(accentColor)} />
          <div style={styles.spinnerRing(accentColor)} />
        </div>

        <h1 style={styles.title}>
          {title}
          <span style={{ opacity: 0.6 }}>{".".repeat(dots)}</span>
        </h1>
        <p style={styles.subtitle}>{subtitle}</p>
      </div>
    </div>
  );
}

const keyframes = `
@keyframes float1 { 0%,100% { transform: translate(0,0) } 50% { transform: translate(40px,-30px) } }
@keyframes float2 { 0%,100% { transform: translate(0,0) } 50% { transform: translate(-50px,40px) } }
@keyframes spin { to { transform: rotate(360deg) } }
@keyframes fadeUp { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: translateY(0) } }
@keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: .5 } }
`;

const styles = {
  container: (accent: string): React.CSSProperties => ({
    position: "relative",
    height: "100vh",
    width: "100vw",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: `radial-gradient(circle at 30% 20%, #1a1f2e 0%, #0a0c10 60%)`,
    fontFamily: "'Inter', system-ui, sans-serif",
    color: accent,
  }),
  orb: {
    position: "absolute" as const,
    borderRadius: "50%",
    filter: "blur(90px)",
    opacity: 0.35,
  },
  orb1: (accent: string): React.CSSProperties => ({
    width: 400,
    height: 400,
    background: accent,
    top: "10%",
    left: "10%",
    animation: "float1 8s ease-in-out infinite",
  }),
  orb2: (accent: string): React.CSSProperties => ({
    width: 320,
    height: 320,
    background: "#a94fff",
    bottom: "5%",
    right: "10%",
    animation: "float2 10s ease-in-out infinite",
    color: accent,
  }),
  content: {
    position: "relative" as const,
    zIndex: 1,
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    animation: "fadeUp .6s ease-out",
  },
  logo: {
    width: 96,
    height: 96,
    objectFit: "contain" as const,
    marginBottom: 32,
  },
  logoPlaceholder: (accent: string): React.CSSProperties => ({
    width: 72,
    height: 72,
    borderRadius: 20,
    background: `linear-gradient(135deg, ${accent}, #a94fff)`,
    marginBottom: 32,
    animation: "pulse 2s ease-in-out infinite",
  }),
  spinnerWrap: {
    position: "relative" as const,
    width: 56,
    height: 56,
    marginBottom: 28,
  },
  spinner: (accent: string): React.CSSProperties => ({
    position: "absolute",
    inset: 0,
    borderRadius: "50%",
    border: "3px solid rgba(255,255,255,0.08)",
    borderTopColor: accent,
  }),
  spinnerRing: (accent: string): React.CSSProperties => ({
    position: "absolute",
    inset: 0,
    borderRadius: "50%",
    border: "3px solid transparent",
    borderTopColor: accent,
    animation: "spin 0.9s linear infinite",
  }),
  title: {
    color: "#fff",
    fontSize: 28,
    fontWeight: 600,
    margin: 0,
    letterSpacing: 0.3,
  },
  subtitle: {
    color: "rgba(255,255,255,0.45)",
    fontSize: 15,
    marginTop: 8,
  },
};
