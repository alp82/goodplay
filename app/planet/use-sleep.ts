import { type RefObject, useEffect, useRef } from "react";
import { useIsAsleep } from "../back/pages";
import { letGo } from "./ghost.ts";

/** Below a game's page a planet waits. When somebody comes back it goes on, and its own cover takes the place of the one that flew there. */
export function useSleep(sleep: ((isAsleep: boolean) => void) | undefined, ghost: RefObject<HTMLImageElement | null>): void {
  const isAsleep = useIsAsleep();
  const hasSlept = useRef(false);
  useEffect(() => {
    if (!sleep || (!isAsleep && !hasSlept.current)) return;
    sleep(isAsleep);
    if (!isAsleep && ghost.current) void letGo(ghost.current);
    hasSlept.current = isAsleep;
  }, [sleep, isAsleep, ghost]);
}
