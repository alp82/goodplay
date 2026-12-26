import { NO_STEAM, type Imported } from "../../core/taste/imported.ts";
import type { Received } from "../account/received.ts";
import { brought, type BrowserSteam } from "./imported.ts";
import { addChanges, changesBetween, hasChanges, stepBetween, takeBack, type Taken } from "../../core/taste/changes.ts";
import { EMPTY_FORM, lean, type PlayState, say, sayState, type TasteForm, type Verdict } from "../../core/taste/verdicts.ts";
import { type Keeper, type Kept, KEYS, keepIn, type Link, readKept } from "./storage.ts";
import { SAYS } from "./words.ts";

/** So many steps can be taken back. */
const MOST_STEPS = 50;

export type { Keeper, Link } from "./storage.ts";

/** One thing that somebody did, for the note about it and for taking it back. */
export interface Step {
  number: number;
  /** The game that it was about. */
  game: number | null;
  /** What to say about it, such as "Loved it" and the game's name. */
  says: string;
  about: string | null;
  verdict: Verdict | null;
  state: PlayState | null;
  /** There is nothing to take back about it, such as when it took something back itself. */
  undone: boolean;
  /** It leaves somebody without their games until they sign in again. */
  signIn?: boolean;
}

export interface ListState {
  steam: BrowserSteam;
  form: TasteForm;
  /** By the number of the game: the opinion, or "want" for a game without one that they want to play. */
  verdicts: ReadonlyMap<number, Verdict>;
  states: ReadonlyMap<number, PlayState>;
  step: Step | null;
  canUndo: boolean;
  /** Nobody keeps the last change: not the browser, as in some private windows, and no account either. */
  lost: boolean;
  link: Link | null;
}

export type Says = Pick<Step, "says"> & Partial<Omit<Step, "number">>;
export const NOTHING: ListState = { steam: NO_STEAM, form: EMPTY_FORM, verdicts: new Map(), states: new Map(), step: null, canUndo: false, lost: false, link: null };

/**
 * What somebody said about games, as this browser keeps it. Without an account
 * it lives here and nowhere else. With one, this is a copy that also works
 * without a connection, and `app/account/sync.ts` keeps it the same as on all
 * their other devices. Plain TypeScript, so that it can be tested without a page.
 */
export class OwnList {
  /** Called after every change. */
  tell: (before: Link | null) => void = () => {};
  readonly #storage: () => Keeper;
  #state: ListState | null = null;
  #steps = 0;
  #taken: Taken[] = [];
  /** Kept only in this tab, separate from the keyboard history of opinions. */
  #notice?: { link: Link | null; write: string; games: Imported[]; words?: Taken; restoring?: string };
  /** The browser refuses to keep anything, so only this page knows. */
  #isAlone = false;
  #last = 0;

  constructor(storage: () => Keeper) {
    this.#storage = storage;
  }

  get state(): ListState {
    return (this.#state ??= stateOf(this.#stored()));
  }

  // What somebody says

  /**
   * Says what somebody thinks of a game, or that they want to play it. The same
   * word again takes it back, and null the one that is there.
   */
  say(game: { id: number; name: string }, verdict: Verdict | null) {
    const before = this.#now().form.games.find(({ id }) => id === game.id)?.verdict;
    if (verdict === "want" || (verdict === null && before === "want")) return this.sayState(game, verdict);
    const next = before === verdict ? null : verdict;
    if (next === null && before === undefined) return;
    this.#step((form) => say(form, game, next, this.#tick()), { game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next });
  }

  /** Says where somebody is with a game. Their opinion stays. The same word again takes it back. */
  sayState(game: { id: number; name: string }, state: PlayState | null) {
    const before = this.#now().form.states?.find(({ id }) => id === game.id)?.state;
    const next = before === state ? null : state;
    if (next === null && before === undefined) return;
    this.#step((form) => sayState(form, game, next, this.#tick()), {
      game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next === "want" ? next : null, state: next,
    });
  }

  /** A word that the page has wrong about them no longer counts. Once more, and their games decide again whether it is true. */
  turn(word: { key: string; text: string }) {
    const isOut = this.#now().form.traits[word.key] === "either";
    this.#step((form) => lean(form, word.key, isOut ? null : "either", this.#tick()), { says: isOut ? "Counts again" : "No longer counts", about: word.text });
  }

  /** A refresh replaces the imported games only. Opinions and states stay in the form. */
  importSteam(games: Imported[]) {
    const now = this.#now();
    if (!this.current(this.state.link)) return;
    this.#notice = undefined;
    this.#keep({ ...now, steam: brought(now.steam ?? NO_STEAM, games, now.link?.is === "in") });
  }

  removeSteam() {
    const { link, steam } = this.state;
    const now = this.#now();
    if (!this.current(link) || !now.steam?.games.length || !sameLibrary(steam, now.steam)) return this.reread(null);
    const empty = brought(steam, [], link?.is === "in");
    const write = empty.pending ?? empty.written;
    if (!write) return;
    this.#notice = { link, write, games: steam.games };
    this.#keep({ ...now, steam: empty }, empty.pending ? null : { says: "Removed Steam games" });
  }

  get restoring() {
    return this.#notice?.restoring;
  }

  /** The previous library stays out of storage until the server has checked
   * the account and committed the conditional restore. */
  toSend(): BrowserSteam | null {
    const { steam } = this.state;
    const undo = this.#notice;
    if (!undo?.restoring) return steam;
    if (!this.current(undo.link) || !sameLibrary(steam, this.#now().steam)) {
      this.reread(null);
      return null;
    }
    return { games: undo.games, revision: steam.revision, pending: undo.restoring };
  }

  /** A click names one step. Only the keyboard may search older opinions. */
  undo(number?: number) {
    const { step, link } = this.state;
    if (number !== undefined && (!step || number !== step.number || step.undone)) return;
    if (!this.current(link)) return this.reread(null);
    const now = this.#now();
    if (this.#notice) return this.#undoImport(now);
    for (let word = this.#taken.pop(); word; word = this.#taken.pop()) {
      const form = takeBack(now.form, word);
      if (form) return this.#keep({ ...now, form, link: this.#noted(now, form) }, { says: "Taken back", about: step?.about ?? null, undone: true });
      if (number !== undefined) break;
    }
    this.#set({ ...this.state, step: null, canUndo: this.#taken.length > 0 });
  }

  #undoImport(now: Kept) {
    const undo = this.#notice;
    if (!undo) return;
    if (undo.restoring || !this.state.step) return;
    if (this.#isAlone) return this.clearStep();
    if (!this.current(undo.link) || now.steam?.written !== undo.write || !sameLibrary(this.state.steam, now.steam)) return this.reread(null);
    if (now.link?.is === "in") {
      undo.restoring = crypto.randomUUID();
      return this.#set({ ...this.state, step: null });
    }
    this.#notice = undefined;
    this.#keep({ ...now, steam: brought(now.steam, undo.games, false) }, { says: "Taken back", undone: true });
  }

  /** The note was read, or its time is over. Taking back still works from the keyboard. */
  clearStep() {
    if (!this.state.step) return;
    this.#notice = undefined;
    this.#set({ ...this.state, step: null, canUndo: this.#taken.length > 0 });
  }

  /** Another tab said something. */
  reread(key: string | null) {
    if (key !== null && !KEYS.includes(key)) return;
    const [before, now] = [this.#state?.link, this.#stored()];
    // Somebody has left there. What they did here isn't for the next one to take back.
    if (before?.visit !== now.link?.visit || !this.current(before ?? null)) this.#taken = [];
    this.#notice = undefined;
    this.#set({ ...stateOf(now), canUndo: this.#taken.length > 0 });
  }

  // The account

  /** Read storage too. The other tab’s message may still be on its way. */
  current(asked: Link | null) {
    const { link } = this.#now();
    if (asked?.is === "joining" && link?.is === "joining" && link.target?.write !== asked.target?.write) return false;
    return link?.is === asked?.is && link?.visit === asked?.visit && (asked?.is !== "in" || (link?.is === "in" && link.account === asked.account));
  }

  /** Somebody is signed in, and this browser doesn't know it yet. */
  join() {
    const { link } = this.#now();
    if (link && link.is !== "ended") return;
    this.#notice = undefined;
    this.#taken = [];
    this.#keep({ ...this.#now(), link: { is: "joining", visit: crypto.randomUUID(), left: link && { account: link.account, waiting: link.waiting } } });
  }

  /** Apply the account answer to what is here now, including other tabs' changes. */
  receive(read: (now: Kept) => Received | undefined) {
    const result = read(this.#now());
    if (!result) return;
    const { next, previous, undo } = result;
    const { steam, link } = next;
    if (previous && undo && steam?.written) this.#notice = { link, write: steam.written, games: previous, words: undo };
    else if (undo) this.#take(undo);
    else if (this.#notice) this.#acknowledge(result);
    this.#keep(next, result.says);
  }

  #acknowledge(result: Received) {
    const undo = this.#notice;
    if (!undo) return;
    const { steam, form } = result.next;
    if (steam?.pending === undo.write) return;
    if (steam?.written === undo.write) {
      if (!this.state.step && !undo.restoring) result.says = { says: "Removed Steam games" };
      return;
    }
    this.#notice = undefined;
    if (undo.restoring && steam?.written === undo.restoring) {
      const before = undo.words && takeBack(form, undo.words);
      if (before) {
        result.next.link = this.#noted(result.next, before);
        result.next.form = before;
      }
      result.says = { says: "Taken back", undone: true };
    } else result.says = null;
  }

  /**
   * Another account is signed in here now than the one whose list this is. The
   * two must not mix. When it is the same person, because two accounts of
   * theirs have become one, what wasn't sent yet still counts.
   */
  swap() {
    const { link } = this.#now();
    this.#notice = undefined;
    this.#taken = [];
    this.#keep({ form: EMPTY_FORM, link: { is: "joining", visit: crypto.randomUUID(), left: link?.is === "in" ? { account: link.account, waiting: link.waiting } : null } });
  }

  /** The account doesn't know this browser any more. Without an account the list here was never part of one, so it stays. */
  end() {
    const { form, link, steam = NO_STEAM } = this.#now();
    if (link?.is === "joining" && link.target) return this.leave("out");
    if (link?.is === "joining") return this.#keep({ form, steam, link: link.left && { is: "ended", ...link.left } });
    if (link?.is !== "in") return;
    this.#notice = undefined;
    this.#taken = [];
    this.#keep({ form: EMPTY_FORM, link: { ...link, is: "ended" } }, { says: "You’re signed out. Your games are in your account.", undone: true, signIn: true });
  }

  /**
   * Somebody has signed out here, or deleted their account. The next person at
   * this computer finds nothing of theirs. A word said while signing out waits
   * for them, just as when their time was over.
   */
  leave(how: "out" | "delete") {
    const { link } = this.#now();
    const waits = how === "out" && link && link.is !== "joining" && hasChanges(link.waiting);
    this.#notice = undefined;
    this.#taken = [];
    const says = how === "delete" ? "Your account is deleted, and everything in it." : waits ? "You’re signed out. Your last changes follow when you’re back." : "You’re signed out. Your games are in your account.";
    this.#keep({ form: EMPTY_FORM, link: waits ? { ...link, is: "ended" } : null }, { says, undone: true });
  }

  // Keeping it

  #step(change: (form: TasteForm) => TasteForm, says: Says) {
    const now = this.#now();
    const form = change(now.form);
    this.#take(stepBetween(now.form, form));
    this.#keep({ ...now, form, link: this.#noted(now, form) }, says);
  }

  #take(step: Taken) {
    this.#notice = undefined;
    this.#taken.push(step);
    if (this.#taken.length > MOST_STEPS) this.#taken.shift();
  }

  /** With an account, every step is also a change that it has to hear about. */
  #noted({ form: before, link }: Kept, after: TasteForm): Link | null {
    if (link?.is !== "in") return link;
    return { ...link, waiting: addChanges(link.waiting, changesBetween(before, after, this.#tick(), link.revision)) };
  }

  /** The time, and never the same one twice. */
  #tick = () => (this.#last = Math.max(Date.now(), this.#last + 1));

  /** Another tab may have said something a moment ago, and its message can still be on the way. */
  #now(): Kept {
    return this.#isAlone ? this.state : this.#stored();
  }

  #stored(): Kept {
    return readKept(this.#storage);
  }

  #keep({ form, link, steam = NO_STEAM }: Kept, says: Says | "same" | null = null) {
    try {
      keepIn(this.#storage(), { form, link, steam });
      this.#isAlone = false;
    } catch {
      this.#isAlone = true;
    }
    if (says !== null && says !== "same") this.#steps += 1;
    const step: Step | null = says === "same" ? this.state.step : says && { number: this.#steps, game: null, about: null, verdict: null, state: null, undone: false, ...says };
    const canUndo = this.#notice ? !!step && !this.#isAlone : this.#taken.length > 0;
    this.#set({ ...stateOf({ form, link, steam }), step, canUndo, lost: this.#isAlone && link?.is !== "in" });
  }

  #set(state: ListState) {
    const before = this.#state?.link ?? null;
    this.#state = state;
    this.tell(before);
  }
}

const stateOf = ({ form, link, steam = NO_STEAM }: Kept): ListState => ({
  ...NOTHING, form, link, steam, verdicts: new Map(form.games.map(({ id, verdict }) => [id, verdict])), states: new Map(form.states?.map(({ id, state }) => [id, state])),
});


const sameLibrary = (a: BrowserSteam, b?: BrowserSteam) =>
  a.revision === b?.revision && a.pending === b.pending && a.written === b.written;
