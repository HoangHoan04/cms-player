import { useEffect } from "react";
import homeLayer1 from "../../assets/images/home-layer-1_v2.webp";
import homeLayer2 from "../../assets/images/home-layer-2_v2.webp";
import homeLayer3 from "../../assets/images/home-layer-3_v2.webp";
import homeLayer4 from "../../assets/images/home-layer-4_v2.webp";
import homeLayer5 from "../../assets/images/home-layer-5_v2.webp";
import bgImg from "../../assets/images/bg.jpg";

export function WelcomeScreen({ onFinished }: { onFinished: () => void }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onFinished();
    }, 4500);
    return () => clearTimeout(timer);
  }, [onFinished]);

  return (
    <div
      style={{
        position: "relative",
        height: "100vh",
        width: "100vw",
        overflow: "hidden",
        background: "#020617",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'DM Sans', 'Inter', sans-serif",
      }}
    >
      <style>{`
        @keyframes fly-in-bg {
          from { opacity: 0; filter: blur(20px); }
          to { opacity: 1; filter: blur(0); }
        }
        @keyframes fly-in-l1 {
          0% { transform: scale(0.3); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes fly-in-l2 {
          0% { transform: translateX(-150vw) rotate(-20deg); opacity: 0; }
          100% { transform: translateX(0) rotate(0deg); opacity: 1; }
        }
        @keyframes fly-in-l3 {
          0% { transform: translateY(-150vh); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        @keyframes fly-in-l4 {
          0% { transform: translateX(150vw) rotate(20deg); opacity: 0; }
          100% { transform: translateX(0) rotate(0deg); opacity: 1; }
        }
        @keyframes fly-in-l5 {
          0% { transform: translate(100vw, -100vh) scale(0.5); opacity: 0; }
          100% { transform: translate(0, 0) scale(1); opacity: 1; }
        }

        @keyframes float-l1 {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes float-l2 {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(-12px) translateX(4px); }
        }
        @keyframes float-l3 {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-10px) scale(1.015); }
        }
        @keyframes float-l4 {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(-15px) translateX(-4px); }
        }
        @keyframes float-l5 {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-18px); }
        }

        @keyframes fade-in-text {
          0% { opacity: 0; transform: translateY(30px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Background Image */}
      <img
        src={bgImg}
        alt="Background"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          zIndex: 0,
          animation: "fly-in-bg 1.2s cubic-bezier(0.25, 1, 0.5, 1) forwards",
        }}
      />

      {/* Decorative Orbs */}
      <div
        style={{
          position: "absolute",
          top: "-10%",
          right: "-10%",
          width: "50vmin",
          height: "50vmin",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 70%)",
          filter: "blur(50px)",
          zIndex: 1,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "-10%",
          left: "-10%",
          width: "50vmin",
          height: "50vmin",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(168,85,247,0.15) 0%, transparent 70%)",
          filter: "blur(50px)",
          zIndex: 1,
        }}
      />

      {/* Layer Animation Container */}
      <div
        style={{
          position: "relative",
          width: "60vmin",
          maxWidth: "90vw",
          maxHeight: "65vh",
          aspectRatio: "4/3",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: "4vmin",
        }}
      >
        <img
          src={homeLayer1}
          alt="Layer 1"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            zIndex: 10,
            animation: "fly-in-l1 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards, float-l1 6s ease-in-out infinite 1.5s",
          }}
        />
        <img
          src={homeLayer2}
          alt="Layer 2"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            zIndex: 20,
            animation: "fly-in-l2 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards, float-l2 7s ease-in-out infinite 1.5s",
          }}
        />
        <img
          src={homeLayer3}
          alt="Layer 3"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            zIndex: 30,
            animation: "fly-in-l3 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards, float-l3 8s ease-in-out infinite 1.5s",
          }}
        />
        <img
          src={homeLayer4}
          alt="Layer 4"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            zIndex: 40,
            animation: "fly-in-l4 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards, float-l4 9s ease-in-out infinite 1.5s",
          }}
        />
        <img
          src={homeLayer5}
          alt="Layer 5"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            zIndex: 50,
            animation: "fly-in-l5 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards, float-l5 10s ease-in-out infinite 1.5s",
          }}
        />
      </div>

      {/* Greeting Text */}
      <div
        style={{
          position: "relative",
          zIndex: 3,
          textAlign: "center",
          animation: "fade-in-text 1.2s cubic-bezier(0.25, 1, 0.5, 1) 1.6s forwards",
          opacity: 0,
          marginTop: "2vmin",
        }}
      >
        <h2
          style={{
            fontSize: "clamp(24px, 4.5vmin, 64px)",
            fontWeight: 800,
            letterSpacing: "-0.5px",
            margin: "0 0 1.5vmin 0",
            background: "linear-gradient(to right, #ffffff, #c7d2fe, #ffffff)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            textShadow: "0 4px 12px rgba(255,255,255,0.05)",
          }}
        >
          Xin chào!
        </h2>
        <p
          style={{
            fontSize: "clamp(14px, 2.5vmin, 32px)",
            fontWeight: 500,
            color: "#94a3b8",
            margin: 0,
            letterSpacing: "0.2px",
          }}
        >
          Chào mừng đến với hệ thống CMS
        </p>
      </div>
    </div>
  );
}
