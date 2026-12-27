import { type Imported, NO_STEAM, type SteamList } from "../../core/taste/imported.ts";
import { type BrowserSteam, shownSteam } from "./imported.ts";
import { addChanges, changesBetween, stepBetween, takeBack, type Taken } from "../../core/taste/changes.ts";
import { EMPTY_FORM, type PlayState, say, sayState, type TasteForm, type Verdict } from "../../core/taste/verdicts.ts";
import { type Keeper, type Kept, KEYS, keepIn, type Link, readKept } from "./storage.ts";
import { SAYS } from "./words.ts";

/** So many steps can be taken back. */
const MOST_STEPS = 50;

export type { Keeper, Link } from "./storage.ts";

/** What has become of something that was pressed here, and what was said about games in the same step. */
export interface News {
  says?: Says;
  words?: Taken;
}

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
  /**
   * Takes back what it did to the games from Steam, see `steam-steps.ts`. Null
   * when they have changed since. Only the tab where it was pressed has this.
   */
  back?: { to: (now: Kept) => BrowserSteam | null; tooLate: string };
  /** The last word about a game came with it, and goes with it. */
  hasWord?: boolean;
  /** There is nothing to take back about it, such as when it took something back itself. */
  undone: boolean;
  /** Where it goes on, such as to signing in again. */
  goesOn?: { to: string; text: string };
}

export interface ListState {
  /** What the pages show, and what the account hasn't confirmed. Beside that stands what the account has, as far as `known`. */
  steam: SteamList & Pick<BrowserSteam, "change"> & { known?: Imported[] };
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
  /** The part for accounts follows here what becomes of a change, see `app/account/seldom.ts`. `isPressed` says that somebody has just made it in this tab. */
  news: (next: Kept, before: ListState, isPressed: boolean) => News | null = () => null;
  /** Sends a change to the games from Steam. Only the tab where it was pressed does so at once. */
  send: () => void = () => {};
  readonly #storage: () => Keeper;
  #state: ListState | null = null;
  #steps = 0;
  #taken: Taken[] = [];
  /** What a removal took away, until the account has confirmed it. */
  removed: { link: Link; write: string; games: Imported[] } | undefined;
  /** The browser refuses to keep anything, so only this page knows. */
  #alone: Kept | null = null;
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
    this.step((form, at) => ({ form: say(form, game, next, at), says: { game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next } }));
  }

  /** Says where somebody is with a game. Their opinion stays. The same word again takes it back. */
  sayState(game: { id: number; name: string }, state: PlayState | null) {
    const before = this.#now().form.states?.find(({ id }) => id === game.id)?.state;
    const next = before === state ? null : state;
    if (next === null && before === undefined) return;
    this.step((form, at) => ({
      form: sayState(form, game, next, at),
      says: { game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next === "want" ? next : null, state: next },
    }));
  }

  /** Somebody does something else to what the browser keeps, see `steam-steps.ts`. Nothing happens to a list that they haven't seen. */
  press(how: (now: Kept, seen: ListState) => { next: Kept; says?: Says | undefined } | null) {
    const done = this.current(this.state.link) && how(this.#now(), this.state);
    if (!done) return this.reread(null);
    this.#keep(done.next, this.#news(done.next, true) ?? done.says);
    this.send();
  }

  /** A click names one step. Only the keyboard may search older opinions. */
  undo(number?: number) {
    const { step, link } = this.state;
    if (number !== undefined && (!step || number !== step.number || step.undone)) return;
    if (!this.current(link)) return this.reread(null);
    const now = this.#now();
    if (step?.back) {
      const steam = step.back.to(now);
      const word = step.hasWord && this.#taken.pop();
      if (!steam) return this.#keep(now, { says: step.back.tooLate, undone: true });
      const form = (word && takeBack(now.form, word)) || now.form;
      // With an account it is said when it has counted.
      return this.press(() => ({ next: { form, link: this.#noted(now, form), steam }, says: now.link ? undefined : { says: "Taken back", undone: true } }));
    }
    for (let word = this.#taken.pop(); word; word = this.#taken.pop()) {
      const form = takeBack(now.form, word);
      if (form) return this.#keep({ ...now, form, link: this.#noted(now, form) }, { says: "Taken back", about: step?.about ?? null, undone: true });
      if (number !== undefined) break;
    }
    this.#clear();
  }

  /** The note was read, or its time is over. Taking back still works from the keyboard. */
  clearStep() {
    if (this.state.step) this.#clear();
  }

  #clear() {
    this.#set({ ...this.state, step: null, canUndo: this.#taken.length > 0 });
  }

  /** Another tab said something. */
  reread(key: string | null) {
    if (key !== null && !KEYS.includes(key)) return;
    const [before, now] = [this.#state?.link, this.#stored()];
    // Somebody has left there. What they did here isn't for the next one to take back.
    if (before?.visit !== now.link?.visit || !this.current(before ?? null)) this.#taken = [];
    if (this.#alone) this.#alone = now;
    // Another tab can have been the one that heard what became of something pressed here.
    const news = this.#news(now);
    this.#show(now, news ?? (this.state.step?.back?.to(now) ? "same" : null));
  }

  // The account

  /** Read storage too. The other tab’s message may still be on its way. */
  current = (asked: Link | null) => isSameLink(asked, this.#now().link);

  /** Somebody is signed in, and this browser doesn't know it yet. */
  join() {
    const { link } = this.#now();
    if (link && link.is !== "ended") return;
    this.#taken = [];
    this.#keep({ ...this.#now(), link: { is: "joining", visit: crypto.randomUUID(), left: link && { account: link.account, waiting: link.waiting } } });
  }

  /** Apply the account answer to what is here now, including other tabs' changes. */
  receive(read: (now: Kept) => Kept | undefined) {
    const now = this.#now();
    const next = read(now);
    if (next) this.#keep(next, this.#news(next) ?? (now.link?.is === "joining" ? null : "same"));
  }

  /** The list here belongs to nobody who is signed in here any more, see `app/account/depart.ts`. */
  depart(read: (now: Kept) => { next: Kept; says?: Says }) {
    const { next, says } = read(this.#now());
    this.#taken = [];
    this.#keep(next, says);
  }

  /** What has become of a change, once that is known. */
  #news(next: Kept, isPressed = false): Says | undefined {
    const { says, words } = this.news(next, this.state, isPressed) ?? {};
    if (words) this.#take(words);
    return says;
  }

  // Keeping it

  /** Changes what somebody said, which can be taken back. */
  step(change: (before: TasteForm, at: number) => { form: TasteForm; says: Says }) {
    const now = this.#now();
    const { form, says } = change(now.form, this.#tick());
    this.#take(stepBetween(now.form, form));
    this.#keep({ ...now, form, link: this.#noted(now, form) }, says);
  }

  #take(step: Taken) {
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
    return this.#alone ?? this.#stored();
  }

  #stored(): Kept {
    return readKept(this.#storage);
  }

  #keep({ form, link, steam = NO_STEAM }: Kept, says?: Says | "same" | null) {
    try {
      keepIn(this.#storage(), { form, link, steam });
      this.#alone = null;
    } catch {
      this.#alone = { form, link, steam };
    }
    this.#show({ form, link, steam }, says);
  }

  #show(now: Kept, says?: Says | "same" | null) {
    const step: Step | null = says === "same" ? this.state.step : !says ? null : { ...NO_STEP, number: (this.#steps += 1), ...says };
    const canUndo = step?.back !== undefined || this.#taken.length > 0;
    this.#set({ ...stateOf(now), step, canUndo, lost: this.#alone !== null && now.link?.is !== "in" });
  }

  #set(state: ListState) {
    const before = this.#state?.link ?? null;
    this.#state = state;
    this.tell(before);
  }
}

const NO_STEP: Omit<Step, "number" | "says"> = { game: null, about: null, verdict: null, state: null, undone: false };

/** Whether it is still the same visit of the same account, or nobody's. */
export const isSameLink = (one: Link | null, other: Link | null) =>
  one?.is === other?.is && one?.visit === other?.visit && (one?.is !== "in" || (other?.is === "in" && one.account === other.account));

const stateOf = ({ form, link, steam = NO_STEAM }: Kept): ListState => {
  const { revision, change }: BrowserSteam = steam;
  return {
    ...NOTHING, form, link, steam: { revision, games: shownSteam(steam), ...(change && { change, known: steam.games }) },
    verdicts: new Map(form.games.map(({ id, verdict }) => [id, verdict])), states: new Map(form.states?.map(({ id, state }) => [id, state])),
  };
};
