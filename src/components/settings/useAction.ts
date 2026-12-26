import { useCallback, useState } from "react";

export interface ActionResult {
  ok: boolean;
  text: string;
}

/** Chạy một việc, khoá nút trong lúc chờ và giữ lại câu báo kết quả */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);

  const run = useCallback(
    async (action: () => Promise<unknown>, done: string, failed: string) => {
      setBusy(true);
      setResult(null);
      try {
        await action();
        setResult({ ok: true, text: done });
      } catch (err) {
        setResult({ ok: false, text: `${failed}: ${(err as Error).message}` });
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return { busy, result, run };
}
