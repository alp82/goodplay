import { NO_STEAM, readSteamList, type SteamList } from "../../core/taste/imported.ts";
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
  steam?: SteamList;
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
  const account = signedIn(link)?.account ?? null;
  const isTheirs = own !== null && link?.is !== "ended" && (own.of === null || own.of === account);
  // Nobody is signed in any more, and an older version knew nothing of this entry.
  if (own?.of && link === null) drop(storage, STATES);
  // A tab can see the form before the account entry. Older forms have no owner.
  const form = withStates(formOf(read(FORM), account), isTheirs ? own.states : []);
  const raw = read(STEAM);
  // Older tabs can sign out without knowing about this entry.
  const steam = isRecord(raw) && raw.of === account ? readSteamList(raw) : null;
  if (isRecord(raw) && raw.of && raw.of !== account) drop(storage, STEAM);
  return { form, steam: steam ?? NO_STEAM, link: own ? withWaiting(link, own, form) : link };
}

function formOf(value: unknown, account: string | null) {
  return isRecord(value) && value.of && value.of !== account ? EMPTY_FORM : readForm(value) ?? EMPTY_FORM;
}

function drop(storage: () => Keeper, key: string) {
  try {
    storage().removeItem(key);
  } catch {
    // Where nothing can be removed, nothing was kept.
  }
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

const signedIn = (link: Link | null) => link?.is === "in" ? link : null;

export function keepIn(storage: Keeper, { form, link, steam = NO_STEAM }: Kept) {
  const keepsSteam = steam.revision || steam.games.length;
  if (!keepsSteam) storage.removeItem(STEAM);
  const { states = [], ...older } = form;
  const signed = signedIn(link);
  const of = signed?.account;
  if (form.games.length === 0 && Object.keys(form.traits).length === 0) storage.removeItem(FORM);
  else storage.setItem(FORM, JSON.stringify({ ...older, of }));
  keepCollections(storage, link, of);
  if (link === null) storage.removeItem(ACCOUNT);
  else storage.setItem(ACCOUNT, JSON.stringify({ ...withoutStates(link), visit: link.visit }));
  // The last one, because it is dropped when it belongs to an account that isn't there.
  const waits = link?.is === "joining" ? link.left : link;
  const own: KeptStates = {
    of: of ?? null, revision: signed && signed.states, states,
    waiting: waits && waits.waiting.states.length > 0 ? { account: waits.account, states: waits.waiting.states } : null,
  };
  if (states.length === 0 && own.waiting === null && own.revision === null) storage.removeItem(STATES);
  else storage.setItem(STATES, JSON.stringify(own));
  if (keepsSteam) storage.setItem(STEAM, JSON.stringify({ ...steam, of: own.of }));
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

// Only a change of visit needs to parse custom lists. Never mix a guest's
// new work with an ended visit.
function keepCollections(storage: Keeper, link: Link | null, of?: string) {
  const key = catalogKey("goodplay.collections");
  const waiting = key + ".waiting";
  if (link?.is === "joining" || (!storage.getItem(key) && !storage.getItem(waiting))) return;
  try {
    if (sameOwner(storage, link, of)) return;
    const data = JSON.parse(storage.getItem(key) ?? "null");
    if (link?.is === "ended" && data?.owner === link.account) {
      storage.removeItem(key);
      const rows = data.rows.filter((row: { pending?: unknown }) => row.pending);
      if (rows.length) storage.setItem(waiting, JSON.stringify({ owner: data.owner, rows }));
    } else if (of) {
      joinCollections(storage, key, waiting, of, data);
    } else if (!link) {
      if (data?.owner) storage.removeItem(key);
      storage.removeItem(waiting);
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    storage.removeItem(key);
    storage.removeItem(waiting);
  }
}

function joinCollections(storage: Keeper, key: string, waiting: string, of: string, data: { owner: string | null; rows: unknown[] } | null) {
  const left = JSON.parse(storage.getItem(waiting) ?? "null");
  const rows = [...(left?.owner === of ? left.rows : []), ...(data && (!data.owner || data.owner === of) ? data.rows : [])];
  storage.removeItem(waiting);
  storage.setItem(key, JSON.stringify({ owner: of, rows }));
}

function sameOwner(storage: Keeper, link: Link | null, of?: string) {
  const was = JSON.parse(storage.getItem(ACCOUNT) ?? "null");
  return was?.is === link?.is && was?.account === of;
}
