import { useEffect, useEffectEvent, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

/** Marks a way to a planet that begins anew: GoodPlay's name, and the two places in the header. */
export const ANEW = { anew: true };

/** Does it whenever somebody begins anew while this is there. Going back to such a page is no new beginning. */
export function useAnew(then: () => void): void {
  const { key, state } = useLocation() as { key: string; state: Partial<typeof ANEW> | null };
  const isBack = useNavigationType() === "POP";
  const last = useRef(key);
  const begins = useEffectEvent(then);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    if (state?.anew && !isBack) begins();
  }, [key, state, isBack]);
}
