import { useCallback, useEffect, useRef, useState } from "react";
import { ROOT } from "../../../core/language.ts";

/** Null when the server can't be reached, and undefined when somebody typed on in the meantime. */
type Asked<Answer> = Promise<Answer | null | undefined>;

/** Null when the server can't be reached. */
export const ask = <Answer>(path: string, signal: AbortSignal): Promise<Answer | null> =>
  fetch(ROOT + path, { signal }).then((response) => (response.ok ? (response.json() as Promise<Answer>) : null)).catch(() => null);

/**
 * Asks the server for a path, and again whenever it changes. The last answer
 * stays until the next one is there. It is null when the server can't be
 * reached: a fetcher of the router would take the whole page away for that.
 * `hurry` asks at once instead of waiting for more letters.
 */
export function useAnswer<Answer>(path: string | null, wait = 0): { answer: Answer | null | undefined; hurry: () => Asked<Answer> } {
  const [answer, setAnswer] = useState<Answer | null>();
  const asking = useRef<(() => Asked<Answer>) | null>(null);
  useEffect(() => {
    if (path === null) return;
    const control = new AbortController();
    const send = async (): Asked<Answer> => {
      const said = await ask<Answer>(path, control.signal);
      if (control.signal.aborted) return undefined;
      setAnswer(said);
      return said;
    };
    let sent: Asked<Answer> | undefined;
    const once = () => (sent ??= send());
    const start = setTimeout(once, wait);
    asking.current = () => {
      clearTimeout(start);
      return once();
    };
    return () => {
      clearTimeout(start);
      asking.current = null;
      control.abort();
    };
  }, [path, wait]);
  return { answer, hurry: useCallback(async () => asking.current?.(), []) };
}

/** Only Atlas asks for an exact combination. */
export function askForMatches(id: number, body: string, signal: AbortSignal) {
  return fetch(ROOT + "/feel/atlas/" + id, {
    method: "POST",
    body,
    cache: "no-store",
    headers: { "content-type": "application/json" },
    signal,
  });
}
