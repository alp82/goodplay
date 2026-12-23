import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Asks the server for a path, and again whenever it changes. The last answer
 * stays until the next one is there. It is null when the server can't be
 * reached: a fetcher of the router would take the whole page away for that.
 * `hurry` asks at once instead of waiting for more letters.
 */
export function useAnswer<Answer>(path: string | null, wait = 0): { answer: Answer | null | undefined; hurry: () => void } {
  const [answer, setAnswer] = useState<Answer | null>();
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (path === null) return;
    const control = new AbortController();
    const ask = async () => {
      waiting.current = null;
      try {
        const response = await fetch(path, { signal: control.signal });
        const said = response.ok ? ((await response.json()) as Answer) : null;
        if (!control.signal.aborted) setAnswer(said);
      } catch {
        if (!control.signal.aborted) setAnswer(null);
      }
    };
    const start = setTimeout(ask, wait);
    waiting.current = () => {
      clearTimeout(start);
      void ask();
    };
    return () => {
      clearTimeout(start);
      waiting.current = null;
      control.abort();
    };
  }, [path, wait]);
  return { answer, hurry: useCallback(() => waiting.current?.(), []) };
}
