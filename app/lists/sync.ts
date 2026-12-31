import { post } from "./ask";
import { rebase, type Edit, type Saved, type Result, type Refusal } from "../../core/collection-sync.ts";
import { SHARED_GAMES, type Book } from "../../core/lists.ts";
import { catalogKey } from "../taste/catalog.ts";
import { ownList } from "../taste/store.ts";
import type { Link } from "../taste/storage.ts";

export const storageKey = catalogKey("goodplay.collections");
export const eventName = "goodplay:collections";
interface Attempt {
  stamp: string;
  book: Book | null;
}
interface Pending {
  base: Book | null | "creating";
  at: number;
  stamp: string;
  sent?: boolean;
  earlier?: Attempt[];
}
interface Share {
  trip: string;
  stamp: string;
  until: number;
  state?: "used" | "cancelled";
}
type Local = Saved & { share?: Share; refused?: Refusal; pending?: Pending };
interface Shelf {
  owner: string | null;
  rows: Local[];
}
const stamp = () => crypto.randomUUID();
const notify = () => window.dispatchEvent(new Event(eventName));
export function read(owner: string | null): Shelf {
  const data = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Shelf | null;
  if (!data || (data.owner !== null && data.owner !== owner)) return { owner, rows: [] };
  return { owner, rows: data.rows.map(protect) };
}
export const fullLink = (row?: Saved) => !!row?.link && (row.book?.items.length ?? 0) >= SHARED_GAMES;

// Concurrent additions can be legal on each device but too many together.
// Keep both edits in the draft and leave the published revision untouched.
function protect(row: Local): Local {
  if (row.pending && row.link && row.book && row.book.items.length > SHARED_GAMES) return { ...row, refused: "linked" };
  return row;
}
export const visible = (s: Shelf) => s.rows.flatMap((row) => (row.book ? [row.book] : []));
export function store(data: Shelf) {
  localStorage.setItem(storageKey, JSON.stringify(data));
  notify();
}
function dirty(row: Local, book: Book | null): Local {
  const { refused, pending, share, ...clean } = row;
  // Keep the destination across edits while signing in, never the consent.
  if(share && !share.state && !row.revision && book) book={...book,audience:"private"};
  const destination = share && !row.revision ? { share: { ...share, state: "cancelled" as const } } : {};
  const base = pending && pending.base !== "creating" ? pending.base : row.book;
  // Until the next edit, row.book itself is the submitted snapshot. Preserve
  // only actual submissions, never every keystroke or repeated network retry.
  let earlier = pending?.earlier;
  if (pending?.sent && !refused) {
    earlier = [{ stamp: pending.stamp, book: row.book }, ...(earlier ?? [])].slice(0, 8);
  }
  return { ...clean, ...destination, book, pending: { base, at: Date.now(), stamp: stamp(), ...(earlier ? { earlier } : {}) } };
}
// The browser lock surrounds only the re-read and commit. Apply the intent of
// the rendered tab to the latest data, including writes from a neighbouring tab.
export function revise(data: Shelf, before: Book[], after: Book[]) {
  const all = new Map(data.rows.map((row) => [row.key, row]));
  const original = new Map(before.map((b) => [b.key, b]));
  const next = new Map(after.map((b) => [b.key, b]));
  for (const key of new Set([...original.keys(), ...next.keys()])) {
    const old = original.get(key) ?? null,
      fresh = next.get(key) ?? null;
    if (old === fresh) continue;
    const row = all.get(key) ?? { key, book: null, changed: 0, revision: 0, link: null, blocked: false };
    if (!old && row.book) continue;
    if (old && !row.book) continue;
    if (!fresh && !data.owner) {
      all.delete(key);
      continue;
    }
    if (old && fresh && fullLink(row) && old.items.length >= SHARED_GAMES && fresh.items.length > old.items.length) continue;
    const book = old ? rebase(old, fresh, row.book) : fresh;
    all.set(key, protect(dirty(row, book)));
  }
  return { ...data, rows: [...all.values()] };
}

function expired(rows: Map<string, Local>, sent: Local | undefined, result: Result) {
  if (sent && !result.rows.some((r) => r.key === sent.key) && rows.get(sent.key)?.pending?.stamp === sent.pending?.stamp) rows.delete(sent.key);
  for (const [key, revision] of Object.entries(result.gone)) {
    if (rows.get(key)?.revision === revision) rows.delete(key);
  }
}
// Only a receipt proves that an earlier submission became the common base.
// A request that never reached the server is still an unsaved local change.
function commonBase(mine: Pending, receipts: string[], book: Book | null) {
  const delivered = mine.earlier?.find((attempt) => receipts.includes(attempt.stamp));
  if (delivered) return delivered.book;
  return mine.base === "creating" ? book : mine.base;
}
function withTrip(saved: Saved, receipts: string[], share?: Share): Local {
  // Only the acknowledged guest edit can be published on return. Keep
  // the destination for a second tab even after the first has published.
  return share && (share.state || receipts.includes(share.stamp)) ? { ...saved, share } : saved;
}
function receive(data: Shelf, sent: Local | undefined, result: Result) {
  const rows = new Map(data.rows.map((row) => [row.key, row]));
  expired(rows, sent, result);
  for (const { receipts = [], ...saved } of result.rows) {
    const local = rows.get(saved.key);
    if (local && local.revision >= saved.revision) continue;
    const mine = local?.pending;
    const accepted = result.accepted && sent?.key === saved.key;
    if (!mine || !local || receipts.includes(mine.stamp) || (accepted && sent.pending?.stamp === mine.stamp)) {
      rows.set(saved.key, withTrip(saved, receipts, local?.share));
      continue;
    }
    const base = accepted ? sent.book : commonBase(mine, receipts, local.book);
    const book = !local.book || !saved.book ? null : rebase(base, local.book, saved.book, mine.at + result.now - Date.now() >= saved.changed);
    const pending = { base: saved.book, at: mine.at, stamp: stamp() };
    rows.set(saved.key, JSON.stringify(book) === JSON.stringify(saved.book) ? saved : protect({ ...saved, book, pending }));
  }
  return { ...data, rows: [...rows.values()] };
}
const ready = (r: Local) => r.pending && !r.refused;
type Visit = Extract<Link, { is: "in" }>;

// Save the attempt under the browser lock before starting the request. A
// reply can reach another tab first, or arrive as part of another book's page.
function prepare(link: Visit) {
  if (!ownList.current(link)) return null;
  const snapshot = read(link.account);
  const sent = snapshot.rows.find(ready);
  if (sent?.pending && !sent.pending.sent) {
    sent.pending.sent = true;
    store(snapshot);
  }
  const edit: Edit | undefined = sent?.pending && {
    key: sent.key,
    revision: sent.revision,
    changed: sent.pending.at,
    book: sent.book,
    stamp: sent.pending.stamp,
  };
  const known = Object.fromEntries(snapshot.rows.filter((row) => row.revision).map((row) => [row.key, row.revision]));
  return { edit, known, sent };
}

async function refusalOf(response: Response): Promise<Refusal> {
  if (response.status === 413) return "size";
  const reason = (await response.json().catch(() => null))?.reason;
  return reason === "limit" || reason === "count" || reason === "missing" || reason === "space" ? reason : "invalid";
}

async function send(link: Visit) {
  const account = link.account;
  while (ownList.current(link)) {
    const batch = await ownList.turn(() => prepare(link));
    if (!batch) return false;
    const { sent, edit, known } = batch;
    const response = await post({ account, edit, now: Date.now(), known });
    if (sent && (response.status === 400 || response.status === 413)) {
      const reason = await refusalOf(response);
      await ownList.turn(() => {
        if (!ownList.current(link)) return;
        const shelf = read(account);
        const row = shelf.rows.find((r) => r.key === sent.key);
        if (!row?.pending || row.pending.stamp !== sent.pending?.stamp) return;
        row.refused = reason;
        store(shelf);
      });
      continue;
    }
    if (!response.ok) return false;
    const result: Result = await response.json();
    const done = await ownList.turn(() => {
      if (!ownList.current(link)) return false;
      const next = receive(read(account), sent, result);
      if (sent || result.rows.length || Object.keys(result.gone).length || !localStorage.getItem(storageKey)) store(next);
      if (result.more || next.rows.some(ready)) return null;
      return !next.rows.some((r) => r.pending);
    });
    if (done !== null) return done;
  }
  return false;
}

export async function retry(account: string, key: string) {
  await ownList.turn(() => {
    const { link } = ownList.state;
    if (link?.is !== "in" || link.account !== account || !ownList.current(link)) return;
    const shelf = read(account);
    const row = shelf.rows.find((r) => r.key === key);
    if (!row?.refused) return;
    delete row.refused;
    store(shelf);
  });
  return flush();
}

let flight: Promise<boolean> | undefined;
export function flush() {
  if (flight) return flight;
  const link = ownList.state.link;
  if (link?.is !== "in") return Promise.resolve(true);
  flight = send(link)
    .catch(() => false)
    .finally(() => {
      flight = undefined;
      notify();
    });
  return flight;
}
let timer: ReturnType<typeof setTimeout>;
export function soon() {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), 450);
}
