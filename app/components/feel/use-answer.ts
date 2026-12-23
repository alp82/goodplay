import { useEffect, useState } from "react";

/**
 * Asks the server for a path, and again whenever it changes. The last answer
 * stays until the next one is there. It is null when the server can't be
 * reached: a fetcher of the router would take the whole page away for that.
 */
export function useAnswer<Answer>(path: string | null, wait = 0): Answer | null | undefined {
  const [answer, setAnswer] = useState<Answer | null>();
  useEffect(() => {
    if (path === null) return;
    const control = new AbortController();
    const ask = async () => {
      try {
        const response = await fetch(path, { signal: control.signal });
        const said = response.ok ? ((await response.json()) as Answer) : null;
        if (!control.signal.aborted) setAnswer(said);
      } catch {
        if (!control.signal.aborted) setAnswer(null);
      }
    };
    const start = setTimeout(ask, wait);
    return () => {
      clearTimeout(start);
      control.abort();
    };
  }, [path, wait]);
  return answer;
}
