import { useSyncExternalStore } from "react";
import { idsIn, isOneOf, isPlayed, type Opinion, OPINIONS, type OwnWord, type OwnWords, type PlayState, type Verdict } from "../../core/taste/verdicts.ts";
import { type Link, type ListState, NOTHING, OwnList } from "./list.ts";
import { forget } from "./remembered.ts";

export const ownerOf = (link: Link | null) => link?.is === "in" ? (link.visit ?? link.account) : (link?.is ?? "guest");

/** The one list of this page. Every tab reads and writes the same entries of the browser's storage, see `list.ts`. */
export const ownList = new OwnList(() => localStorage);

/** A game can have a state, an opinion and hours from Steam. Count it once. */
export function gameCount({ form, steam }: ListState): number {
  const games = idsIn(form);
  for (const [id] of steam.games) games.add(id);
  return games.size;
}

const listeners = new Set<() => void>();
ownList.tell = (before) => {
  if (ownerOf(before) !== ownerOf(ownList.state.link)) forget();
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

type Game = { id: number; name: string };

/**
 * What somebody said about one game: what they think of it, and where they are
 * with it. This and `sayWord` are all that a page needs for it.
 */
export function useOwnWords(id: number): OwnWords & { isPlayed: boolean } {
  const verdict = useVerdict(id);
  const state = useSyncExternalStore(subscribe, () => ownList.state.states.get(id), () => undefined);
  const words: OwnWords = { opinion: verdict === "want" ? undefined : verdict, state };
  return { ...words, isPlayed: isPlayed(words) };
}
/** Says what somebody thinks of a game. Where they are with it stays, and only "want to play" ends. The same word again takes it back, and so does null. */
export const sayOpinion = (game: Game, opinion: Opinion | null) => {
  if (opinion !== null || ownList.state.verdicts.get(game.id) !== "want") ownList.say(game, opinion);
};
/** Says where somebody is with a game. What they think of it stays. The same word again takes it back, and so does null. */
export const sayState = (game: Game, state: PlayState | null) => ownList.sayState(game, state);

/** The same for whichever of the eight words it is. */
export const sayWord = (game: Game, word: OwnWord) => (isOneOf(OPINIONS, word) ? sayOpinion(game, word) : sayState(game, word));

/** A word that the page has wrong about them no longer counts. Once more, and their games decide again whether it is true. */
export const turnWord = (word: { key: string; text: string }) => ownList.turn(word);
export const undo = () => ownList.undo();
export const clearStep = () => ownList.clearStep();

/** While the page is being taken over from the server nobody has said anything yet, and right after that it knows. */
export function useTaste(): ListState {
  return useSyncExternalStore(subscribe, () => ownList.state, () => NOTHING);
}

export function useVerdict(id: number): Verdict | undefined {
  return useSyncExternalStore(subscribe, () => ownList.state.verdicts.get(id), () => undefined);
}

/** The number of the last step when it said this very word about this very game, or 0. */
export function useJustSaid(id: number, word: OwnWord | undefined): number {
  return useSyncExternalStore(
    subscribe,
    () => {
      const { step } = ownList.state;
      return word && step?.game === id && (step.verdict ?? step.state) === word ? step.number : 0;
    },
    () => 0,
  );
}

/** What somebody has said, for whatever happens outside of a component. */
export const formNow = () => ownList.state.form;

const never = () => () => {};
/** Whether the page runs in a browser already, so that what the browser keeps is known. */
export const useIsHere = () => useSyncExternalStore(never, () => true, () => false);
