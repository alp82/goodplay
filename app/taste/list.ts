import { addChanges, applyChanges, type Changes, changesBetween, changesOf, clockIsBehind, hasChanges, type ListAnswer, NO_CHANGES, readChanges, stepBetween, takeBack, type Taken, withoutChanges } from "../../core/taste/changes.ts";
import { EMPTY_FORM, lean, readForm, say, type TasteForm, type Verdict } from "../../core/taste/verdicts.ts";
import { SAYS } from "./words.ts";

/**
 * What somebody said about games, as this browser keeps it. Without an account
 * it lives here and nowhere else. With one, this is a copy that also works
 * without a connection, and `app/account/sync.ts` keeps it the same as on all
 * their other devices. Plain TypeScript, so that it can be tested without a page.
 */
const FORM = "goodplay.taste";
/** The account that the list belongs to, and what it doesn't know yet. */
const ACCOUNT = "goodplay.account";
/** So many steps can be taken back. */
const MOST_STEPS = 50;

export type Keeper = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What an account doesn't know yet. */
interface Waiting {
  account: string;
  waiting: Changes;
}
export type Link =
  /** Somebody has only just signed in here. `left` is from before, when their time was over. */
  | { is: "joining"; left: Waiting | null }
  /** The list is the one of revision `revision`, with what is waiting on top of it. */
  | ({ is: "in"; revision: number } & Waiting)
  /** They were signed out from somewhere else. Their list isn't here any more, and what the account had missed waits until they are back. */
  | ({ is: "ended" } & Waiting);

/** One thing that somebody did, for the note about it and for taking it back. */
export interface Step {
  number: number;
  /** The game that it was about. */
  game: number | null;
  /** What to say about it, such as "Loved it" and the game's name. */
  says: string;
  about: string | null;
  verdict: Verdict | null;
  /** There is nothing to take back about it, such as when it took something back itself. */
  undone: boolean;
  /** It leaves somebody without their games until they sign in again. */
  signIn?: boolean;
}

export interface ListState {
  form: TasteForm;
  /** By the number of the game. */
  verdicts: ReadonlyMap<number, Verdict>;
  step: Step | null;
  canUndo: boolean;
  /** Nobody keeps the last change: not the browser, as in some private windows, and no account either. */
  lost: boolean;
  link: Link | null;
}

type Says = Pick<Step, "says"> & Partial<Omit<Step, "number">>;
const games = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "game" : "games"}`;
export const NOTHING: ListState = { form: EMPTY_FORM, verdicts: new Map(), step: null, canUndo: false, lost: false, link: null };

export class OwnList {
  /** Called after every change. */
  tell: () => void = () => {};
  readonly #storage: () => Keeper;
  #state: ListState | null = null;
  #steps = 0;
  #taken: Taken[] = [];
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

  /** Says what somebody thinks of a game. The same word again takes it back. */
  say(game: { id: number; name: string }, verdict: Verdict | null) {
    const before = this.#now().form.games.find(({ id }) => id === game.id)?.verdict;
    const next = before === verdict ? null : verdict;
    if (next === null && before === undefined) return;
    this.#step((form) => say(form, game, next, this.#tick()), { game: game.id, says: next ? SAYS[next].text : "Taken back", about: game.name, verdict: next });
  }

  /** A word that the page has wrong about them no longer counts. Once more, and their games decide again whether it is true. */
  turn(word: { key: string; text: string }) {
    const isOut = this.#now().form.traits[word.key] === "either";
    this.#step((form) => lean(form, word.key, isOut ? null : "either", this.#tick()), { says: isOut ? "Counts again" : "No longer counts", about: word.text });
  }

  forget() {
    this.#step(() => EMPTY_FORM, { says: "Everything is forgotten" }, true);
  }

  /** Takes back the last step that still can be. What another device said about the same game since then stays. */
  undo() {
    const about = this.state.step?.about ?? null;
    const now = this.#now();
    for (let step = this.#taken.pop(); step; step = this.#taken.pop()) {
      const form = takeBack(now.form, step);
      if (form) return this.#keep({ ...now, form, link: this.#noted(now, form) }, { says: "Taken back", about, undone: true });
    }
    // Nothing of it is left to take back, and the button goes.
    this.#set({ ...this.state, step: null, canUndo: false });
  }

  /** The note was read, or its time is over. Taking back still works from the keyboard. */
  clearStep() {
    if (this.state.step) this.#set({ ...this.state, step: null });
  }

  /** Another tab said something. */
  reread(key: string | null) {
    if (key !== FORM && key !== ACCOUNT && key !== null) return;
    const [before, now] = [this.#state?.link, this.#stored()];
    // Somebody has left there. What they did here isn't for the next one to take back.
    if (before?.is === "in" && !(now.link?.is === "in" && now.link.account === before.account)) this.#taken = [];
    this.#set({ ...stateOf(now), canUndo: this.#taken.length > 0 });
  }

  // The account

  /** Somebody is signed in, and this browser doesn't know it yet. */
  join() {
    const { link } = this.#now();
    if (link && link.is !== "ended") return;
    this.#keep({ ...this.#now(), link: { is: "joining", left: link && { account: link.account, waiting: link.waiting } } });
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
    if (link?.is === "joining" && asked.is === "joining") return this.#move(now.form, link.left, answer);
    if (link?.is !== "in" || asked.is !== "in" || link.account !== asked.account || account !== link.account || revision < link.revision) return;
    // Nothing new on either side, which is what most answers say.
    if (!form && revision === link.revision && !hasChanges(sent)) return;
    const waiting = withoutChanges(link.waiting, sent);
    this.#keep({ form: form ? applyChanges(withNames(form, now.form), waiting) : now.form, link: { ...link, revision, waiting } }, "same");
  }

  /** The list of this browser moves into the account. Of two words about one game the newer one counts. */
  #move(here: TasteForm, left: Waiting | null, { account, revision, form, now, joined: formerly = [] }: ListAnswer) {
    const there = withNames(form ?? {}, here);
    const behind = clockIsBehind(Date.now(), now);
    const known = new Map(there.games.map(({ id, at }) => [id, at]));
    const all = changesOf(here);
    // It has been decided here with the account's list at hand, so its revision is the base. An old "forget
    // everything" says nothing about games that the account has never heard of.
    const newer: Changes = {
      ...all,
      games: all.games.filter(({ id, at }) => (known.get(id) ?? 0) < at + behind).map((change) => ({ ...change, base: revision })),
      traits: all.traits.filter(({ trait, changed }) => !(trait in there.traits) || (there.leant?.[trait] ?? 0) < changed + behind).map((change) => ({ ...change, base: revision })),
    };
    // What they did here before their time was over, unless this is another account.
    const old = left?.account === account ? left.waiting : left && formerly.includes(left.account) ? inOtherList(left.waiting) : NO_CHANGES;
    const before = applyChanges(there, old);
    const joined = withNames(applyChanges(before, newer), here);
    const step = stepBetween(before, joined);
    const link: Link = { is: "in", account, revision, waiting: addChanges(old, newer) };
    const hadNone = before.games.length === 0 && Object.keys(before.traits).length === 0;
    const added = step.games.filter(({ was, is }) => was?.verdict !== is?.verdict).length;
    if (added === 0 && step.traits.length === 0) return this.#keep({ form: joined, link });
    if (hadNone) {
      // There was nothing to join it with, so there is nothing to take back.
      return this.#keep({ form: joined, link }, { says: added === 1 ? "Your game is in your account now" : `Your ${games(added)} are in your account now`, undone: true });
    }
    this.#take(step);
    this.#keep({ form: joined, link }, { says: added > 0 ? `Added ${games(added)} from this browser` : "Added what you said in this browser" });
  }

  /**
   * Another account is signed in here now than the one whose list this is. The
   * two must not mix. When it is the same person, because two accounts of
   * theirs have become one, what wasn't sent yet still counts.
   */
  swap() {
    const { link } = this.#now();
    this.#taken = [];
    this.#keep({ form: EMPTY_FORM, link: { is: "joining", left: link?.is === "in" ? { account: link.account, waiting: link.waiting } : null } });
  }

  /** The account doesn't know this browser any more. Without an account the list here was never part of one, so it stays. */
  end() {
    const { form, link } = this.#now();
    if (link?.is === "joining") return this.#keep({ form, link: link.left && { is: "ended", ...link.left } });
    if (link?.is !== "in") return;
    this.#taken = [];
    this.#keep({ form: EMPTY_FORM, link: { is: "ended", account: link.account, waiting: link.waiting } }, { says: "You’re signed out. Your games are in your account.", undone: true, signIn: true });
  }

  /**
   * Somebody has signed out here, or deleted their account. The next person at
   * this computer finds nothing of theirs. Only when their time was over
   * already, what the account hasn't heard waits for them.
   */
  leave(how: "out" | "delete") {
    const { link } = this.#now();
    const waits = how === "out" && link?.is === "ended" && hasChanges(link.waiting);
    this.#taken = [];
    const says = how === "delete" ? "Your account is deleted, and everything in it." : waits ? "You’re signed out. Your last changes follow when you’re back." : "You’re signed out. Your games are in your account.";
    this.#keep({ form: EMPTY_FORM, link: waits ? link : null }, { says, undone: true });
  }

  // Keeping it

  #step(change: (form: TasteForm) => TasteForm, says: Says, forgets = false) {
    const now = this.#now();
    const form = change(now.form);
    this.#take(stepBetween(now.form, form));
    this.#keep({ ...now, form, link: this.#noted(now, form, forgets) }, says);
  }

  #take(step: Taken) {
    this.#taken.push(step);
    if (this.#taken.length > MOST_STEPS) this.#taken.shift();
  }

  /** With an account, every step is also a change that it has to hear about. */
  #noted({ form: before, link }: Pick<ListState, "form" | "link">, after: TasteForm, forgets = false): Link | null {
    if (link?.is !== "in") return link;
    const [changed, base] = [this.#tick(), link.revision];
    const changes = forgets ? { ...NO_CHANGES, forget: { changed, base } } : changesBetween(before, after, changed, base);
    return { ...link, waiting: addChanges(link.waiting, changes) };
  }

  /** The time, and never the same one twice. */
  #tick = () => (this.#last = Math.max(Date.now(), this.#last + 1));

  /** Another tab may have said something a moment ago, and its message can still be on the way. */
  #now(): Pick<ListState, "form" | "link"> {
    return this.#isAlone ? this.state : this.#stored();
  }

  #stored(): Pick<ListState, "form" | "link"> {
    const read = (key: string): unknown => {
      try {
        return JSON.parse(this.#storage().getItem(key) ?? "null");
      } catch {
        return null;
      }
    };
    return { form: readForm(read(FORM)) ?? EMPTY_FORM, link: readLink(read(ACCOUNT)) };
  }

  #keep({ form, link }: Pick<ListState, "form" | "link">, says: Says | "same" | null = null) {
    try {
      const storage = this.#storage();
      if (form.games.length === 0 && Object.keys(form.traits).length === 0) storage.removeItem(FORM);
      else storage.setItem(FORM, JSON.stringify(form));
      if (link === null) storage.removeItem(ACCOUNT);
      else storage.setItem(ACCOUNT, JSON.stringify(link));
      this.#isAlone = false;
    } catch {
      this.#isAlone = true;
    }
    if (says !== null && says !== "same") this.#steps += 1;
    const step: Step | null = says === "same" ? this.state.step : says && { number: this.#steps, game: null, about: null, verdict: null, undone: false, ...says };
    this.#set({ ...stateOf({ form, link }), step, canUndo: this.#taken.length > 0, lost: this.#isAlone && link?.is !== "in" });
  }

  #set(state: ListState) {
    this.#state = state;
    this.tell();
  }
}

const stateOf = ({ form, link }: Pick<ListState, "form" | "link">): ListState => ({ ...NOTHING, form, link, verdicts: new Map(form.games.map(({ id, verdict }) => [id, verdict])) });

/**
 * Changes to a list that has become part of another one. Its revisions mean
 * nothing there, so only the time decides. "Forget everything" was said about
 * that list alone, and here it would take the other one along.
 */
function inOtherList(changes: Changes): Changes {
  const base = 0;
  return {
    forget: null,
    games: changes.games.map((change) => ({ ...change, base })),
    traits: changes.traits.map((change) => ({ ...change, base })),
  };
}

/** The account doesn't keep the names of the games. This browser may know them. */
function withNames(form: Partial<TasteForm>, here: TasteForm): TasteForm {
  const names = new Map(here.games.map(({ id, name }) => [id, name]));
  return { ...EMPTY_FORM, ...form, games: (form.games ?? []).map((said) => (names.get(said.id) === undefined ? said : { ...said, name: names.get(said.id)! })) };
}

function readLink(from: unknown): Link | null {
  if (typeof from !== "object" || from === null) return null;
  const { is, account, waiting, left, revision } = from as Record<string, unknown>;
  const readWaiting = (one: { account?: unknown; waiting?: unknown } | null | undefined): Waiting | null => {
    const changes = readChanges(one?.waiting);
    return changes && typeof one?.account === "string" ? { account: one.account, waiting: changes } : null;
  };
  if (is === "joining") return { is, left: readWaiting(left as Waiting | null) };
  const mine = readWaiting({ account, waiting });
  if (is === "ended" && mine) return { is, ...mine };
  if (is === "in" && mine && Number.isInteger(revision)) return { is, revision: revision as number, ...mine };
  return null;
}
