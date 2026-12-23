import { useSyncExternalStore } from "react";
import type { Leaning, TasteForm, Verdict } from "../../core/taste/verdicts.ts";
import { type ListState, NOTHING, OwnList } from "./list.ts";

/** The one list of this page. Every tab reads and writes the same entries of the browser's storage, see `list.ts`. */
export const ownList = new OwnList(() => localStorage);

const listeners = new Set<() => void>();
ownList.tell = () => {
  for (const listener of listeners) listener();
};
const follow = ({ key }: StorageEvent) => ownList.reread(key);

function subscribe(listener: () => void) {
  if (listeners.size === 0) addEventListener("storage", follow);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) removeEventListener("storage", follow);
  };
}
export const followList = subscribe;

/** Says what somebody thinks of a game. The same word again takes it back. */
export const sayOf = (game: { id: number; name: string }, verdict: Verdict | null) => ownList.say(game, verdict);
/** Corrects what the page believes about a trait. */
export const leanOn = (word: { key: string; text: string }, leaning: Leaning | null) => ownList.lean(word, leaning);
/** Adds the games of a file to those that are here. */
export const addForm = (form: TasteForm) => ownList.add(form);
export const forgetAll = () => ownList.forget();
export const undo = () => ownList.undo();
export const clearStep = () => ownList.clearStep();

/** While the page is being taken over from the server nobody has said anything yet, and right after that it knows. */
export function useTaste(): ListState {
  return useSyncExternalStore(subscribe, () => ownList.state, () => NOTHING);
}

export function useVerdict(id: number): Verdict | undefined {
  return useSyncExternalStore(subscribe, () => ownList.state.verdicts.get(id), () => undefined);
}

/** The number of the last step when it was a word about this very game, or 0. */
export function useJustSaid(id: number): number {
  return useSyncExternalStore(
    subscribe,
    () => {
      const { step } = ownList.state;
      return step?.game === id && step.verdict !== null ? step.number : 0;
    },
    () => 0,
  );
}

/** What somebody has said, for whatever happens outside of a component. */
export const formNow = () => ownList.state.form;

const never = () => () => {};
/** Whether the page runs in a browser already, so that what the browser keeps is known. */
export const useIsHere = () => useSyncExternalStore(never, () => true, () => false);
