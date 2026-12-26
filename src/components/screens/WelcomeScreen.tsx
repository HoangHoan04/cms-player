import { useEffect } from "react";
import { Logo } from "../ui/Logo";
import { ProgressBar } from "../ui/StatusScreen";

const SHOW_MS = 1800;

export function WelcomeScreen({ onFinished }: { onFinished: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onFinished, SHOW_MS);
    return () => clearTimeout(timer);
  }, [onFinished]);

  return (
    <main className="boot">
      <Logo />
      <ProgressBar />
    </main>
  );
}
