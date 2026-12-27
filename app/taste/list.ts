import { NO_STEAM, type SteamList } from "../../core/taste/imported.ts";
import { addChanges, applyChanges, type Changes, changesBetween, changesOf, clockIsBehind, hasChanges, type ListAnswer, NO_CHANGES, statesLeft, stepBetween, takeBack, type Taken, withoutChanges } from "../../core/taste/changes.ts";
import { EMPTY_FORM, idsIn, opinionsIn, type PlayState, say, sayState, type TasteForm, type Verdict, withStates } from "../../core/taste/verdicts.ts";
import { type Keeper, type Kept, KEYS, keepIn, type Link, readKept } from "./storage.ts";
import { SAYS } from "./words.ts";

/** So many steps can be taken back. */
const MOST_STEPS = 50;

export const STEAM_NOT_JOINED = { says: "Your Steam games didn’t come along, but you can import them again.", undone: true };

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
  /** Only the tab that heard the removal can put the games back. */
  back?: () => Promise<boolean>;
}

export interface ListState {
  steam: SteamList;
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

type Says = Pick<Step, "says"> & Partial<Omit<Step, "number">>;
const countGames = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "game" : "games"}`;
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
  /** The browser refuses to keep anything, so only this page knows. */
  #isAlone = false;
  #last = 0;

  /** Only synchronous work runs inside the browser lock. Never wait for the server here. */
  readonly turn: <T>(change: () => T) => T | Promise<T>;

  constructor(storage: () => Keeper, turn: OwnList["turn"] = (change) => change()) {
    this.turn = turn;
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
    const before = this.state.verdicts.get(game.id);
    if (verdict === "want" || (verdict === null && before === "want")) return this.sayState(game, verdict);
    const next = before === verdict ? null : verdict;
    if (next === null && before === undefined) return;
    return this.step((form, at) => ({ form: say(form, game, next, at), says: { game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next } }));
  }

  /** Says where somebody is with a game. Their opinion stays. The same word again takes it back. */
  sayState(game: { id: number; name: string }, state: PlayState | null) {
    const before = this.state.states.get(game.id);
    const next = before === state ? null : state;
    if (next === null && before === undefined) return;
    return this.step((form, at) => ({
      form: sayState(form, game, next, at),
      says: { game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next === "want" ? next : null, state: next },
    }));
  }

  /** Takes back the last step that still can be. What another device said about the same game since then stays. */
  undo(number?: number) {
    const { step, link } = this.state;
    if (number !== undefined && (!step || number !== step.number || step.undone)) return;
    if (step?.back && (number !== undefined || !this.#presses.size)) return step.back();
    return this.#press(() => {
      if (!this.current(link)) return this.reread(null);
      this.#undo();
    });
  }

  #undo() {
    const about = this.state.step?.about ?? null;
    const now = this.#now();
    for (let word = this.#taken.pop(); word; word = this.#taken.pop()) {
      const form = takeBack(now.form, word);
      if (form) return this.#keep({ ...now, form, link: this.#noted(now, form) }, { says: "Taken back", about, undone: true });
    }
    // Nothing of it is left to take back, and the button goes.
    this.#set({ ...this.state, step: null, canUndo: false });
  }

  /** The note was read, or its time is over. Taking back still works from the keyboard. */
  clearStep() {
    if (this.state.step) this.#set({ ...this.state, step: null, canUndo: this.#taken.length > 0 });
  }

  /** Another tab said something. */
  reread(key: string | null) {
    if (key !== null && !KEYS.includes(key)) return;
    const [before, now] = [this.#state?.link, this.#stored()];
    // Somebody has left there. What they did here isn't for the next one to take back.
    const same = sameVisit(before ?? null, now.link);
    if (!same) this.#taken = [];
    const step = same && this.state.step?.back && this.state.steam.revision === now.steam?.revision ? this.state.step : null;
    this.#set({ ...stateOf(now), step, canUndo: !!step || this.#taken.length > 0 });
  }

  /** Change only the copy of the library, leaving even unsent ratings alone. */
  library({ revision, games }: SteamList, note?: Says) {
    const now = this.#now();
    if (revision < (now.steam?.revision ?? 0)) return;
    this.#keep({ ...now, steam: { revision, games } }, note ?? (this.state.step?.back ? null : "same"));
  }

  // The account

  /** Read storage too. The other tab’s message may still be on its way. */
  current(asked: Link | null, revision?: number) {
    const { link, steam } = this.#now();
    if (asked?.is !== "in" && revision !== undefined && revision !== steam?.revision) return false;
    return sameVisit(asked, link);
  }

  /** Somebody is signed in, and this browser doesn't know it yet. */
  join() {
    const { link } = this.#now();
    if (link && link.is !== "ended") return;
    this.#taken = [];
    this.#keep({ ...this.#now(), link: { is: "joining", visit: crypto.randomUUID(), left: link && { account: link.account, waiting: link.waiting } } });
  }

  /**
   * The account has answered. What somebody did here in the meantime stays on
   * top of it. `asked` is the link that the question was asked with: when
   * somebody has signed out in between, the answer is no longer for them.
   */
  receive(answer: ListAnswer, asked: Link, sent: Changes) {
    const { account, revision, form } = answer;
    const now = this.#now();
    const { link } = now;
    if (link?.is === "joining" && asked.is === "joining") return this.#move(now.form, link, answer);
    if (link?.is !== "in" || asked.is !== "in" || link.account !== asked.account || account !== link.account || revision < link.revision) return;
    // An older version of the server has heard nothing about states. They wait for the next one.
    const heard = answer.states ? sent : { ...sent, states: [] };
    const states = hasStates(answer, asked, sent) ? revision : link.states;
    const steam = newerLibrary(now.steam, answer.steam);
    // Nothing new on either side, which is what most answers say.
    if (steam === now.steam && !form && revision === link.revision && states === link.states && !hasChanges(heard)) return;
    const left = withoutChanges(link.waiting, heard);
    const waiting = form && !answer.states ? { ...left, states: statesLeft(left, now.form, form) } : left;
    this.#keep({ steam, form: form ? applyChanges(withNames(statesOf(answer, now.form), now.form), waiting) : now.form, link: { ...link, revision, states, waiting } }, "same");
  }

  /** The list of this browser moves into the account. Of two words about one game the newer one counts. */
  #move(here: TasteForm, { left, visit }: Extract<Link, { is: "joining" }>, answer: ListAnswer) {
    const { account, revision, now, joined: formerly = [] } = answer;
    const there = withNames(statesOf(answer, EMPTY_FORM), here);
    const behind = clockIsBehind(Date.now(), now);
    // For an older version of the server "want to play" is a word like the opinions, and takes their place.
    const words = new Map((answer.states ? opinionsIn(there) : there.games).map(({ id, at }) => [id, at]));
    const states = new Map(there.states?.map(({ id, at }) => [id, at]));
    const isNewer = (known: ReadonlyMap<number, number>) => ({ id, at }: { id: number; at: number }) => (known.get(id) ?? 0) < at + behind;
    const all = changesOf(here);
    // It has been decided here with the account's list at hand, so its revision is the base. That the
    // account was once emptied says nothing about games that it has never heard of.
    const newer: Changes = {
      ...all,
      games: all.games.filter(isNewer(words)).map((change) => ({ ...change, base: revision })),
      states: all.states.filter((change) => isNewer(states)(change) && (change.state !== "want" || isNewer(words)(change))).map((change) => ({ ...change, base: revision })),
      traits: all.traits.filter(({ trait, changed }) => !(trait in there.traits) || (there.leant?.[trait] ?? 0) < changed + behind).map((change) => ({ ...change, base: revision })),
    };
    // What they did here before their time was over, unless this is another account.
    const old = left?.account === account ? left.waiting : left && formerly.includes(left.account) ? inOtherList(left.waiting) : NO_CHANGES;
    const before = applyChanges(there, old);
    const joined = withNames(applyChanges(before, newer), here);
    const step = stepBetween(before, joined);
    const link: Link = { is: "in", ...(visit && { visit }), account, revision, states: answer.states ? revision : null, waiting: addChanges(old, newer) };
    const steam = answer.steam ?? NO_STEAM;
    const hadNone = idsIn(before).size === 0 && Object.keys(before.traits).length === 0;
    const added = idsIn(step).size;
    if (added === 0 && step.traits.length === 0) return this.#keep({ form: joined, link, steam });
    if (hadNone) {
      // There was nothing to join it with, so there is nothing to take back.
      return this.#keep({ form: joined, link, steam }, { says: added === 1 ? "Your game is in your account now" : `Your ${countGames(added)} are in your account now`, undone: true });
    }
    this.#take(step);
    this.#keep({ form: joined, link, steam }, { says: added > 0 ? `Added ${countGames(added)} from this browser` : "Added what you said in this browser" });
  }

  /**
   * Another account is signed in here now than the one whose list this is. The
   * two must not mix. When it is the same person, because two accounts of
   * theirs have become one, what wasn't sent yet still counts.
   */
  swap() {
    const { link } = this.#now();
    this.#taken = [];
    this.#keep({ form: EMPTY_FORM, link: { is: "joining", visit: crypto.randomUUID(), left: link?.is === "in" ? { account: link.account, waiting: link.waiting } : null } });
  }

  /** The account doesn't know this browser any more. Without an account the list here was never part of one, so it stays. */
  end() {
    const { form, link, steam } = this.#now();
    if (link?.is === "joining") {
      return this.#keep({ form, link: link.left && { is: "ended", ...link.left } }, steam?.games.length ? STEAM_NOT_JOINED : null);
    }
    if (link?.is !== "in") return;
    this.#taken = [];
    this.#keep({ form: EMPTY_FORM, link: { ...link, is: "ended" } }, { says: signedOut(hasChanges(link.waiting)), undone: true, signIn: true });
  }

  /**
   * Somebody has signed out here, or deleted their account. The next person at
   * this computer finds nothing of theirs. A word said while signing out waits
   * for them, just as when their time was over.
   */
  leave(how: "out" | "delete") {
    const { link } = this.#now();
    const waits = how === "out" && link && link.is !== "joining" && hasChanges(link.waiting);
    this.#taken = [];
    const says = how === "delete" ? "Your account is deleted, and everything in it." : signedOut(!!waits);
    this.#keep({ form: EMPTY_FORM, link: waits ? { ...link, is: "ended" } : null }, { says, undone: true });
  }

  // Keeping it

  // The page can disappear before the lock is granted. Only local presses
  // can finish early. A later lock callback must not perform them again.
  readonly #presses = new Set<() => void>();

  #press(change: () => void) {
    const run = () => {
      if (!this.#presses.delete(run)) return;
      if (!this.#presses.size) globalThis.removeEventListener?.("beforeunload", this.finishPresses);
      change();
    };
    // WebKit can close with only beforeunload. Keep the listener for just
    // this wait so ordinary navigation can still use the back/forward cache.
    globalThis.addEventListener?.("beforeunload", this.finishPresses);
    this.#presses.add(run);
    return this.turn(run);
  }

  finishing = false;
  finishPresses = () => {
    this.finishing = true;
    try {
      for (const run of this.#presses) run();
    } finally {
      this.finishing = false;
    }
  };

  /** Changes what somebody said, which can be taken back. */
  step(change: (before: TasteForm, at: number) => { form: TasteForm; says: Says }) {
    const { link } = this.state;
    return this.#press(() => {
      const now = this.#now();
      // The same visit can finish joining while the press waits its turn.
      const joined = link?.is === "joining" && link.visit && now.link?.is === "in" && link.visit === now.link.visit;
      if (!joined && !sameVisit(link, now.link)) return this.reread(null);
      const { form, says } = change(now.form, this.#tick());
      this.#take(stepBetween(now.form, form));
      this.#keep({ ...now, form, link: this.#noted(now, form) }, says);
    });
  }

  #take(step: Taken) {
    this.#taken.push(step);
    if (this.#taken.length > MOST_STEPS) this.#taken.shift();
  }

  /** With an account, every step is also a change that it has to hear about. */
  #noted({ form: before, link }: Kept, after: TasteForm): Link | null {
    if (link?.is !== "in") return link;
    // An answer identifies a word by its time. Another tab can have used
    // this same millisecond for a word that is still on its way.
    const { games, states, traits } = link.waiting;
    for (const { changed } of [...games, ...states, ...traits]) this.#last = Math.max(this.#last, changed);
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
    this.#set({ ...stateOf({ form, link, steam }), step, canUndo: !!step?.back || this.#taken.length > 0, lost: this.#isAlone && link?.is !== "in" });
  }

  #set(state: ListState) {
    const before = this.#state?.link ?? null;
    this.#state = state;
    this.tell(before);
  }
}

const sameVisit = (asked: Link | null, link: Link | null) =>
  link?.is === asked?.is && link?.visit === asked?.visit && (asked?.is !== "in" || (link?.is === "in" && link.account === asked.account));

const signedOut = (waits: boolean) => waits ? "You’re signed out. Your last changes follow when you’re back." : "You’re signed out. Your games are in your account.";

const newerLibrary = (here = NO_STEAM, there?: SteamList) => there && there.revision > here.revision ? there : here;

const stateOf = ({ form, link, steam = NO_STEAM }: Kept): ListState => ({
  ...NOTHING, form, link, steam, verdicts: new Map(form.games.map(({ id, verdict }) => [id, verdict])), states: new Map(form.states?.map(({ id, state }) => [id, state])),
});

/**
 * Whether the states here are those of this answer: it brought them, or it said
 * that there was nothing new. A word from an older page says nothing about
 * them, and the server may have ended one for it.
 */
const hasStates = ({ states, form, revision }: ListAnswer, asked: Extract<Link, { is: "in" }>, sent: Changes) =>
  states === true && (form !== undefined || revision === 0 || (asked.states === asked.revision && sent.games.every(({ opinion }) => opinion !== undefined)));

/** The list of an answer. One from an older version says nothing about states, so those stay that are known here. */
const statesOf = ({ form, states }: ListAnswer, here: TasteForm): Partial<TasteForm> => (form && !states ? withStates({ ...EMPTY_FORM, ...form }, here.states ?? []) : (form ?? {}));

/**
 * Changes to a list that has become part of another one. Its revisions mean
 * nothing there, so only the time decides. That everything was forgotten was
 * said about that list alone, and here it would take the other one along.
 */
function inOtherList(changes: Changes): Changes {
  const base = 0;
  return {
    forget: null,
    games: changes.games.map((change) => ({ ...change, base })),
    states: changes.states.map((change) => ({ ...change, base })),
    traits: changes.traits.map((change) => ({ ...change, base })),
  };
}

/** The account doesn't keep the names of the games. This browser may know them. */
function withNames(form: Partial<TasteForm>, here: TasteForm): TasteForm {
  const names = new Map([...here.games, ...(here.states ?? [])].map(({ id, name }) => [id, name]));
  const named = <T extends { id: number }>(said: T): T => ({ ...said, ...(names.get(said.id) !== undefined && { name: names.get(said.id) }) });
  const { states, ...older } = form;
  return { ...EMPTY_FORM, ...older, games: (form.games ?? []).map(named), ...(states && { states: states.map(named) }) };
}
