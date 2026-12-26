import { CircleAlert, CircleCheck } from "lucide-react";
import type { ActionResult } from "./useAction";

export function ActionNote({ result }: { result: ActionResult | null }) {
  if (!result) return <span role="status" />;
  const Icon = result.ok ? CircleCheck : CircleAlert;
  return (
    <p role="status" className={`note tone-${result.ok ? "ok" : "bad"}`}>
      <Icon className="icon" />
      {result.text}
    </p>
  );
}
