import { useSyncExternalStore } from "react";
import type { OwnWord } from "../../core/taste/verdicts.ts";

export interface Sayable {
  id: number;
  name: string;
}
/** Who holds a cover. With the keyboard and a finger there is nothing to point with, so all signs are there at once. */
export type By = "mouse" | "keys" | "finger";
export interface Held {
  /** The part that lies on the cover. */
  box: HTMLElement;
  game: Sayable;
  by: By;
  /** Counts up, so that the same cover held anew begins anew. */
  number: number;
}

/** Milliseconds until what a finger has opened closes by itself, and after an answer. */
export const [STAYS, IS_DONE] = [6000, 1800];

/** Which game each cover on the page is, wherever it hangs. */
const games = new WeakMap<Element, Sayable>();
export const knows = (box: Element, game: Sayable) => void games.set(box, game);

let held: Held | null = null;
let number = 0;
/** The word that a mouse is on. */
let over: OwnWord | null = null;
let closes: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The one cover that somebody points at, stands on with the keyboard or has touched. Its element may be gone by now, with the page that it was on. */
export const heldNow = (): Held | null => (held?.box.isConnected ? held : null);

export function hold(box: HTMLElement, by: By): void {
  const game = games.get(box);
  if (!game || (held?.box === box && held.by === by)) return;
  number += 1;
  [held, over] = [{ box, game, by, number }, null];
  closeIn(STAYS);
  tell();
}
export function letGo(): void {
  clearTimeout(closes);
  if (!held) return;
  [held, over] = [null, null];
  tell();
}
/** Nothing tells that a finger has left, so what it has opened closes after a while. Somebody who reads it with a screen reader stands in it, and keeps it. */
export function closeIn(milliseconds: number): void {
  clearTimeout(closes);
  if (held?.by === "finger") closes = setTimeout(() => (held?.box.contains(document.activeElement) ? closeIn(STAYS) : letGo()), milliseconds);
}

export const overNow = () => over;
/** Somebody is at the signs right now: with the mouse on one, or with a finger that has opened them. */
export const isAtSigns = () => over !== null || heldNow()?.by === "finger";
export function pointAt(word: OwnWord | null): void {
  if (word === over) return;
  over = word;
  tell();
}

/** These two change only for the cover that is meant, so a wall of hundreds doesn't hear of every move. */
export const useHeld = (own: { current: HTMLElement | null }): Held | null => useSyncExternalStore(subscribe, () => (held && held.box === own.current ? held : null), () => null);
/** Whether a hand is on any cover of the page. */
export const useIsHeld = (): boolean => useSyncExternalStore(subscribe, () => heldNow() !== null, () => false);
export const useOver = (): OwnWord | null => useSyncExternalStore(subscribe, () => over, () => null);

export const isCoarse = () => !matchMedia("(hover: hover) and (pointer: fine)").matches;
