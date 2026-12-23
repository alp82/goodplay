import { useSyncExternalStore } from "react";
import { EMPTY_FORM, joinForms, lean, type Leaning, readForm, say, type TasteForm, type Verdict } from "../../core/taste/verdicts.ts";
import { SAYS } from "./words.ts";

/**
 * What somebody said about games. It lives in this browser and nowhere else:
 * every tab reads and writes the same entry of its storage.
 */
const KEY = "goodplay.taste";
/** So many steps can be taken back. */
const MOST_STEPS = 50;

/** One thing that somebody did, for the note about it and for taking it back. */
export interface Step {
  number: number;
  /** The game that it was about. */
  game: number | null;
  /** What to say about it, such as "Loved it" and the game's name. */
  says: string;
  about: string | null;
  verdict: Verdict | null;
  /** It took something back, so there is nothing more to take back about it. */
  undone: boolean;
}

interface State {
  form: TasteForm;
  /** By the number of the game. */
  verdicts: ReadonlyMap<number, Verdict>;
  step: Step | null;
  canUndo: boolean;
  /** The browser didn't keep the last change, as in some private windows. */
  lost: boolean;
}

const stateOf = (form: TasteForm, more: Partial<State> = {}): State => ({
  form, verdicts: new Map(form.games.map(({ id, verdict }) => [id, verdict])), step: null, canUndo: false, lost: false, ...more,
});
const NOTHING = stateOf(EMPTY_FORM);

let state: State | null = null;
let steps = 0;
const before: TasteForm[] = [];
const listeners = new Set<() => void>();

function stored(): TasteForm {
  try {
    return readForm(JSON.parse(localStorage.getItem(KEY) ?? "null")) ?? EMPTY_FORM;
  } catch {
    return EMPTY_FORM;
  }
}

const current = (): State => (state ??= stateOf(stored()));

function change(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

/** Another tab said something. What this one did can't be taken back any more, or it would undo that as well. */
function follow(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  before.length = 0;
  change(stateOf(stored()));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) addEventListener("storage", follow);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) removeEventListener("storage", follow);
  };
}

function keep(form: TasteForm): boolean {
  try {
    if (form.games.length === 0 && Object.keys(form.traits).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(form));
    return true;
  } catch {
    return false;
  }
}

function step(form: TasteForm, says: Pick<Step, "game" | "says" | "about" | "verdict">) {
  before.push(current().form);
  if (before.length > MOST_STEPS) before.shift();
  steps += 1;
  change(stateOf(form, { step: { number: steps, undone: false, ...says }, canUndo: true, lost: !keep(form) }));
}

/** Says what somebody thinks of a game. The same word again takes it back. */
export function sayOf(game: { id: number; name: string }, verdict: Verdict | null) {
  const { form, verdicts } = current();
  const next = verdicts.get(game.id) === verdict ? null : verdict;
  if (next === null && !verdicts.has(game.id)) return;
  step(say(form, game, next, Date.now()), { game: game.id, says: next ? SAYS[next].text : "Nothing said about it any more", about: game.name, verdict: next });
}

/** Corrects what the page believes about a trait. */
export function leanOn(word: { key: string; text: string }, leaning: Leaning | null) {
  const says = leaning === null ? "Back to what your games say" : { for: "You go for it", either: "You don’t mind it either way", against: "It puts you off" }[leaning];
  step(lean(current().form, word.key, leaning), { game: null, says, about: word.text, verdict: null });
}

/** Adds the games of a file to those that are here. */
export function addForm(form: TasteForm) {
  const count = form.games.length;
  step(joinForms(current().form, form), { game: null, says: `Added ${count.toLocaleString("en")} ${count === 1 ? "game" : "games"} from your file`, about: null, verdict: null });
}

export function forgetAll() {
  step(EMPTY_FORM, { game: null, says: "Everything is forgotten", about: null, verdict: null });
}

export function undo() {
  const form = before.pop();
  if (!form) return;
  const last = current().step;
  steps += 1;
  change(stateOf(form, { step: { number: steps, game: null, says: "Taken back", about: last?.about ?? null, verdict: null, undone: true }, canUndo: before.length > 0, lost: !keep(form) }));
}

/** The note was read, or its time is over. Taking back still works from the keyboard. */
export function clearStep() {
  if (current().step) change({ ...current(), step: null });
}

/** While the page is being taken over from the server nobody has said anything yet, and right after that it knows. */
export function useTaste(): State {
  return useSyncExternalStore(subscribe, current, () => NOTHING);
}

export function useVerdict(id: number): Verdict | undefined {
  return useSyncExternalStore(subscribe, () => current().verdicts.get(id), () => undefined);
}

/** The number of the last step when it was a word about this very game, or 0. */
export function useJustSaid(id: number): number {
  return useSyncExternalStore(
    subscribe,
    () => {
      const { step: last } = current();
      return last?.game === id && last.verdict !== null ? last.number : 0;
    },
    () => 0,
  );
}

/** For whatever happens outside of a component, such as a key. */
export const verdictOf = (id: number) => current().verdicts.get(id);

const never = () => () => {};
/** Whether the page runs in a browser already, so that what the browser keeps is known. */
export const useIsHere = () => useSyncExternalStore(never, () => true, () => false);
