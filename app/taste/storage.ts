import { isOver, keptSteam, type BrowserSteam } from "./imported.ts";
import { addChanges, type Changes, changesOf, NO_CHANGES, readChanges, type StateChange } from "../../core/taste/changes.ts";
import { EMPTY_FORM, isRecord, readForm, readStates, type SaidState, type TasteForm, withStates } from "../../core/taste/verdicts.ts";
import { catalogKey } from "./catalog.ts";

/**
 * Where the browser keeps somebody's list. States have an entry of their own,
 * because a page of an older version that is still open writes the other two
 * anew, without everything that it doesn't know. What it said there counts,
 * and `withStates` finds it.
 */
const FORM = catalogKey("goodplay.taste");
/** The account that the list belongs to, and what it doesn't know yet. */
const ACCOUNT = catalogKey("goodplay.account");
const STATES = catalogKey("goodplay.states");
const STEAM = catalogKey("goodplay.steam");
export const KEYS = [FORM, ACCOUNT, STATES, STEAM];

export type Keeper = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** What an account doesn't know yet. */
export interface Waiting {
  account: string;
  waiting: Changes;
}
/** A new visit even when the same account comes back. Older pages have none. */
export type Link = { visit?: string } & (
  /** Somebody has only just signed in here. `left` is from before, when their time was over. */
  | { is: "joining"; left: Waiting | null }
  /**
   * The list is the one of revision `revision`, with what is waiting on top of
   * it. The states are the ones of revision `states`: an older version takes a
   * newer list without them. Null when they have never come.
   */
  | ({ is: "in"; revision: number; states: number | null } & Waiting)
  /** They were signed out from somewhere else. Their list isn't here any more, and what the account had missed waits until they are back. */
  | ({ is: "ended" } & Waiting)
);

export interface Kept {
  steam?: BrowserSteam;
  form: TasteForm;
  link: Link | null;
}

/** What stands in the entry of the states. */
interface KeptStates {
  /** The account that they belong to. An older version that signs somebody out leaves them here, and then they are nobody's. */
  of: string | null;
  revision: number | null;
  states: SaidState[];
  waiting: { account: string; states: StateChange[] } | null;
}

export function readKept(storage: () => Keeper): Kept {
  const read = (key: string): unknown => {
    try {
      return JSON.parse(storage().getItem(key) ?? "null");
    } catch {
      return null;
    }
  };
  const link = readLink(read(ACCOUNT));
  const own = readOwn(read(STATES));
  const account = link?.is === "in" ? link.account : null;
  const isTheirs = own !== null && link?.is !== "ended" && (own.of === null || own.of === account);
  // Nobody is signed in any more, and an older version knew nothing of this entry.
  if (own?.of && link === null) mend(storage, STATES);
  const form = withStates(readForm(read(FORM)) ?? EMPTY_FORM, isTheirs ? own.states : []);
  const raw = read(STEAM);
  if (isRecord(raw)) {
    // A guest's games stay: another tab can be on its way into an account with them. So does a change
    // that waits: another tab can be signing out just now, and put it away for later.
    if (raw.of !== null && raw.of !== account && (!raw.change || isOver(raw))) mend(storage, STEAM);
    else if (raw.left && isOver(raw.left)) mend(storage, STEAM, { ...raw, left: undefined });
  }
  return { form, steam: keptSteam(raw, account), link: own ? withWaiting(link, own, form) : link };
}

/** Cleans up an entry. Where that can't be done the next visit tries it again, or nothing was kept. */
function mend(storage: () => Keeper, key: string, entry?: object) {
  try {
    if (entry) storage().setItem(key, JSON.stringify(entry));
    else storage().removeItem(key);
  } catch {}
}

/**
 * Puts what is waiting about states back to the rest of it. An older page can
 * have said something else since, which `form` shows and which waits as its own
 * word. Then the state from before must not be sent after it.
 */
function withWaiting(link: Link | null, own: KeptStates, form: TasteForm): Link | null {
  const waitingFor = (account: string) => (own.waiting?.account === account ? own.waiting.states : []);
  const add = (one: Waiting, states: StateChange[]): Waiting => ({ ...one, waiting: { ...one.waiting, states } });
  if (link?.is === "joining") return { ...link, left: link.left && add(link.left, waitingFor(link.left.account)) };
  if (link?.is === "ended") return { ...link, ...add(link, waitingFor(link.account)) };
  if (link?.is !== "in") return link;
  const now = new Map(form.states?.map(({ id, state }) => [id, state]));
  if (own.of === link.account) return { ...link, ...add(link, waitingFor(link.account).filter(({ id, state }) => (now.get(id) ?? null) === state)), states: own.revision };
  if (own.of !== null) return link;
  // An older version has signed them in here. It left the states of this browser behind, and what had waited since their time was over.
  const said = new Set(form.games.map(({ id }) => id));
  const left = waitingFor(link.account).filter(({ id, state }) => state !== "want" || said.has(id));
  const here = changesOf({ ...EMPTY_FORM, states: own.states.filter(({ id, state }) => now.get(id) === state) });
  return { ...link, ...add(link, addChanges({ ...NO_CHANGES, states: left }, here).states) };
}

/** Everything that was ever confirmed has a revision. */
const storesSteam = (steam?: BrowserSteam) => steam && (steam.revision || steam.games.length || steam.change || steam.left);

export function keepIn(storage: Keeper, { form, link, steam }: Kept) {
  const keepsSteam = storesSteam(steam);
  if (!keepsSteam) storage.removeItem(STEAM);
  const { states = [], ...older } = form;
  if (form.games.length === 0 && Object.keys(form.traits).length === 0) storage.removeItem(FORM);
  else storage.setItem(FORM, JSON.stringify(older));
  if (link === null) storage.removeItem(ACCOUNT);
  else storage.setItem(ACCOUNT, JSON.stringify({ ...withoutStates(link), visit: link.visit }));
  // The last one, because it is dropped when it belongs to an account that isn't there.
  const waits = link?.is === "joining" ? link.left : link;
  const own: KeptStates = {
    of: link?.is === "in" ? link.account : null, revision: link?.is === "in" ? link.states : null, states,
    waiting: waits && waits.waiting.states.length > 0 ? { account: waits.account, states: waits.waiting.states } : null,
  };
  if (states.length === 0 && own.waiting === null && own.revision === null) storage.removeItem(STATES);
  else storage.setItem(STATES, JSON.stringify(own));
  if (keepsSteam) storage.setItem(STEAM, JSON.stringify({ ...steam, of: own.of, at: Date.now() }));
}

function withoutStates(link: Link) {
  const strip = ({ account, waiting: { states: _, ...waiting } }: Waiting) => ({ account, waiting });
  if (link.is === "joining") return { is: link.is, left: link.left && strip(link.left) };
  return { is: link.is, ...(link.is === "in" && { revision: link.revision }), ...strip(link) };
}

function readOwn(from: unknown): KeptStates | null {
  if (!isRecord(from)) return null;
  const { of, revision, states, waiting } = from;
  return {
    of: typeof of === "string" ? of : null, revision: Number.isInteger(revision) ? (revision as number) : null, states: readStates(states),
    waiting: isRecord(waiting) && typeof waiting.account === "string" ? { account: waiting.account, states: (readChanges({ states: waiting.states }) ?? NO_CHANGES).states } : null,
  };
}

function readLink(from: unknown): Link | null {
  if (!isRecord(from)) return null;
  const { is, account, waiting, left, revision } = from;
  const visit = typeof from.visit === "string" ? { visit: from.visit } : {};
  const readWaiting = (one: unknown): Waiting | null => {
    const changes = isRecord(one) ? readChanges(one.waiting) : null;
    return changes && isRecord(one) && typeof one.account === "string" ? { account: one.account, waiting: changes } : null;
  };
  if (is === "joining") return { ...visit, is, left: readWaiting(left) };
  const mine = readWaiting({ account, waiting });
  if (is === "ended" && mine) return { ...visit, is, ...mine };
  if (is === "in" && mine && Number.isInteger(revision)) return { ...visit, is, revision: revision as number, states: null, ...mine };
  return null;
}
