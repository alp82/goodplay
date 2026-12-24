import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { hearOwnSteps } from "../own-steps.ts";
import type { WordPlanet } from "./start.ts";

/** Which level an entry of the browser's history stands for, counted from the first one of its address. */
interface Kept {
  /** The number that the router gives its own entries. Ours have that of the one that they come after. */
  idx?: number;
  planetLevel?: number;
}
const kept = (): Kept => (history.state as Kept | null) ?? {};
export const stepsHere = (): number => kept().planetLevel ?? 0;

/** Past whoever listens at `history.pushState` in order to count visits: this is none. */
const keepStep = (state: Kept): void => History.prototype.pushState.call(history, state, "");

/** Of the levels these many have no address of their own: the whole planet, the groups, the rows. Then a word is open. */
const BEFORE_WORD = 3;

/**
 * On a phone "back" leads one level out, as a thumb does: each level is a step in the browser's history.
 * The router doesn't hear of these steps, because the page stays the same.
 */
export function useSteps(path: string, planet: { readonly current: WordPlanet | null }): (level: number) => void {
  const isWord = path !== "/feel" && !path.startsWith("/feel/words/");
  const level = useRef<number | null>(null);
  /** The step that this page asked for itself is on its way. */
  const isOwn = useRef(false);
  const steps = useRef(0);
  const follow = useEffectEvent(() => {
    if (level.current === null || isOwn.current) return;
    const want = isWord ? level.current - BEFORE_WORD : level.current;
    // The address comes along by itself, and takes its own step for that.
    if (want < 0 || (!isWord && want >= BEFORE_WORD) || want === steps.current) return;
    if (want < steps.current) {
      isOwn.current = true;
      history.go(want - steps.current);
    } else for (let k = steps.current + 1; k <= want; k += 1) keepStep({ ...kept(), planetLevel: k });
    steps.current = want;
  });
  const went = useEffectEvent((event: PopStateEvent) => {
    const to = (event.state as Kept | null) ?? {};
    // Another page, or another address of this one.
    if (level.current === null || to.idx !== index.current) return void (isOwn.current = false);
    event.stopImmediatePropagation();
    // It was made at the word before this one.
    history.replaceState(to, "", here.current);
    const by = (to.planetLevel ?? 0) - steps.current;
    steps.current = to.planetLevel ?? 0;
    if (isOwn.current) {
      isOwn.current = false;
      return follow();
    }
    if (by !== 0) planet.current?.step(by > 0 ? 1 : -1);
  });
  const index = useRef<number | undefined>(undefined);
  const here = useRef("");
  useEffect(() => {
    // Another word in place of the one before: the steps below it are still there.
    if (kept().idx === index.current && steps.current > 0) history.replaceState({ ...kept(), planetLevel: steps.current }, "");
    [index.current, here.current, steps.current] = [kept().idx, location.href, stepsHere()];
    follow();
  }, [path]);
  useEffect(() => hearOwnSteps((event) => went(event)), []);
  return useCallback((now: number) => {
    level.current = now;
    follow();
  }, []);
}
