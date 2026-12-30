import { post } from "./ask";
import { rebase, type Edit, type Saved, type Result } from "../../core/collection-sync.ts";
import type { Book } from "../../core/lists.ts";
import { catalogKey } from "../taste/catalog.ts";
import { ownList } from "../taste/store.ts";
import type { Link } from "../taste/storage.ts";

export const storageKey = catalogKey("goodplay.collections");
export const eventName = "goodplay:collections";
type Local = Saved & { pending?: { base: Book | null; at: number; stamp: string } };
interface Shelf {
  owner: string | null;
  rows: Local[];
}
const stamp = () => crypto.randomUUID();
const notify = () => window.dispatchEvent(new Event(eventName));
export function read(owner: string | null): Shelf {
  const data = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Shelf | null;
  if (!data || (data.owner !== null && data.owner !== owner)) return { owner, rows: [] };
  return { owner, rows: data.rows };
}
export const visible = (s: Shelf) => s.rows.flatMap((row) => (row.book ? [row.book] : []));
export function store(data: Shelf) {
  localStorage.setItem(storageKey, JSON.stringify(data));
  notify();
}
function dirty(row: Local, book: Book | null): Local {
  return { ...row, book, pending: { base: row.pending ? row.pending.base : row.book, at: Date.now(), stamp: stamp() } };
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
    const book = old ? rebase(old, fresh, row.book) : fresh;
    all.set(key, dirty(row, book));
  }
  return { ...data, rows: [...all.values()] };
}

function expired(rows: Map<string, Local>, sent: Local | undefined, result: Result) {
  if (sent && !result.rows.some((r) => r.key === sent.key) && rows.get(sent.key)?.pending?.stamp === sent.pending?.stamp) rows.delete(sent.key);
  for (const [key, revision] of Object.entries(result.gone)) {
    if (rows.get(key)?.revision === revision) rows.delete(key);
  }
}
function receive(data: Shelf, sent: Local | undefined, result: Result) {
  const rows = new Map(data.rows.map((row) => [row.key, row]));
  expired(rows, sent, result);
  for (const saved of result.rows) {
    const local = rows.get(saved.key);
    if (local && local.revision >= saved.revision) continue;
    const mine = local?.pending;
    const accepted = result.accepted && sent?.key === saved.key;
    if (!mine || !local || (accepted && sent.pending?.stamp === mine.stamp)) {
      rows.set(saved.key, saved);
      continue;
    }
    const base = accepted ? sent.book : mine.base;
    const book = local.book === null ? null : rebase(base, local.book, saved.book, mine.at + result.now - Date.now() >= saved.changed);
    rows.set(saved.key, JSON.stringify(book) === JSON.stringify(saved.book) ? saved : { ...saved, book, pending: { ...mine, base: saved.book } });
  }
  return { ...data, rows: [...rows.values()] };
}
async function send(link: Extract<Link, { is: "in" }>) {
  const account = link.account;
  while (ownList.current(link)) {
    const snapshot = read(account);
    const sent = snapshot.rows.find((row) => row.pending);
    const edit: Edit | undefined = sent?.pending && { key: sent.key, revision: sent.revision, changed: sent.pending.at, book: sent.book };
    const known = Object.fromEntries(snapshot.rows.map((row) => [row.key, row.revision]));
    const response = await post({ account, edit, now: Date.now(), known });
    if (!response.ok) return false;
    const result: Result = await response.json();
    const again = await ownList.turn(() => {
      if (!ownList.current(link)) return false;
      const current = read(account);
      const next = receive(current, sent, result);
      if (sent || result.rows.length || Object.keys(result.gone).length || !localStorage.getItem(storageKey)) store(next);
      return next.rows.some((r) => r.pending);
    });
    if (!again) return true;
  }
  return false;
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
