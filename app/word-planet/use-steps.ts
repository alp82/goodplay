import { useEffect, useRef, useState } from "react";
import { createPath, type Location, useLocation } from "react-router";
import { useIsAsleep } from "../back/pages";
import { hearOwnSteps } from "../own-steps.ts";
import { HOME, isByFeel, SEARCH } from "../feel/path.ts";
import { groupPath } from "./groups.ts";
import type { WordPlanet } from "./start.ts";
import { type Router, useRouter } from "./use-router.ts";

/** Whether a word is open at an address of the planet: all of it and a group have none. */
export const isWord = (path: string): boolean => path !== HOME && !path.startsWith(groupPath(""));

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

type Planet = { readonly current: WordPlanet | null };

/** The level that one is on, and the steps in the history that stand for it. */
class Steps {
  readonly #planet: Planet;
  #isWord = false;
  /** The level that the entry of the router itself stands for. */
  #from = 0;
  #level: number | null = null;
  #steps = 0;
  /** The step that this page asked for itself is on its way. */
  #isOwn = false;
  /** The browser stands at another entry of the router already, and the page still shows this one. */
  #isAway = false;
  /** The entry of the router that they come after, and its address. */
  #index: number | undefined;
  #here = "";
  #key = "";
  readonly #router: Router;
  constructor(planet: Planet, router: Router) {
    [this.#planet, this.#router] = [planet, router];
  }

  /** The router is at another address already, or on its way to where this planet isn't. The page hears of that a moment later, and on a slow computer a long one. */
  get #isLeft(): boolean {
    const { location, navigation: { location: next } } = this.#router.state;
    return location.key !== this.#key || (next !== undefined && (next.pathname === SEARCH || !isByFeel(next.pathname)));
  }
  /** The page has come back below the hand, and the router hears of it only once the server has answered. */
  #isBack = false;
  wakes(): void {
    this.#isBack = true;
  }
  /** One is at that address. */
  arrives(path: string, isSearch: boolean, at: Location): void {
    [this.#isWord, this.#isBack] = [isWord(path), false];
    // Another word in place of the one before: the steps below it are still there.
    if (kept().idx === this.#index && this.#steps > 0) history.replaceState({ ...kept(), planetLevel: this.#steps }, "");
    [this.#index, this.#here, this.#key, this.#steps] = [kept().idx, createPath(at), at.key, stepsHere()];
    this.#isAway = false;
    // What a search finds hangs on another planet, and that one has no levels.
    if (isSearch) this.#level = null;
    this.#from = this.#isWord ? BEFORE_WORD : 0;
    this.#follow();
  }
  readonly stands = (level: number): void => {
    this.#level = level;
    this.#follow();
  };
  #follow(): void {
    if (this.#level === null || this.#isOwn) return;
    const want = this.#level - this.#from;
    // The address comes along by itself, and takes its own step for that.
    if (want < 0 || (!this.#isWord && this.#level >= BEFORE_WORD) || want === this.#steps) return;
    if (want < this.#steps) {
      this.#isOwn = true;
      history.go(want - this.#steps);
    } else for (let k = this.#steps + 1; k <= want; k += 1) keepStep({ ...kept(), planetLevel: k });
    this.#steps = want;
  }
  /** Somebody went back or forward. */
  readonly went = (event: PopStateEvent): void => {
    const to = (event.state as Kept | null) ?? {};
    // Another page, or another address of this one. Whoever comes back from there before it was shown has to be heard by the router, too, or it would still go there.
    if (this.#level === null || (this.#isLeft && !this.#isBack) || this.#isAway || to.idx !== this.#index) {
      [this.#isOwn, this.#isAway] = [false, to.idx !== this.#index];
      if (!this.#isAway) this.#steps = to.planetLevel ?? 0;
      return;
    }
    event.stopImmediatePropagation();
    // It was made at the word before this one.
    history.replaceState(to, "", this.#here);
    const by = (to.planetLevel ?? 0) - this.#steps;
    this.#steps = to.planetLevel ?? 0;
    if (this.#isOwn) {
      this.#isOwn = false;
      return this.#follow();
    }
    if (by !== 0) this.#planet.current?.step(by > 0 ? 1 : -1);
  };
}

/**
 * On a phone "back" leads one level out, as a thumb does: each level is a step in the browser's history.
 * The router doesn't hear of these steps, because the page stays the same.
 */
export function useSteps(path: string, isSearch: boolean, planet: Planet): (level: number) => void {
  const router = useRouter();
  const [steps] = useState(() => new Steps(planet, router));
  // A search has the path of the whole planet, and still is another entry.
  const at = useLocation();
  useEffect(() => steps.arrives(path, isSearch, at), [steps, path, isSearch, at]);
  const isAsleep = useIsAsleep();
  const slept = useRef(false);
  useEffect(() => {
    if (slept.current && !isAsleep) steps.wakes();
    slept.current = isAsleep;
  }, [steps, isAsleep]);
  useEffect(() => hearOwnSteps(steps.went), [steps]);
  return steps.stands;
}
