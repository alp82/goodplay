import { make, type Book, type Entry } from "./lists.ts";
import { isRecord } from "./taste/verdicts.ts";

export interface Saved {
  key: string;
  revision: number;
  book: Book | null;
  changed: number;
  link: string | null;
  blocked: boolean;
}
export interface Edit {
  key: string;
  revision: number;
  book: Book | null;
  changed: number;
}
export interface Exchange {
  account: string;
  now: number;
  known: Record<string, number>;
  edit?: Edit;
}
export type Refusal = "missing" | "space" | "count" | "size" | "invalid";
export interface Result {
  more?: boolean;
  refused?: Refusal;
  accepted: boolean;
  rows: Saved[];
  gone: Record<string, number>;
  now: number;
}
export const isKey = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const text = (s: unknown, max: number): s is string => typeof s === "string" && s.length <= max && !s.includes(String.fromCharCode(0)) && s.isWellFormed();
const number = (n: unknown, max: number, min = 0): n is number => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;

// Copy only fields belonging to the editor. In particular no account or sharing
// information from a saved draft may become part of a public document.
export function readBook(raw: unknown): Book | null {
  if (
    !isRecord(raw) ||
    !isKey(raw.key) ||
    !text(raw.title, 100) ||
    !number(raw.design, 4) ||
    !Array.isArray(raw.groups) ||
    raw.groups.length !== 6 ||
    !Array.isArray(raw.items)
  )
    return null;
  const groups: Book["groups"] = [],
    items: Entry[] = [],
    ids = new Set<number>();
  for (const g of raw.groups) {
    if (!isRecord(g) || !text(g.name, 24) || !text(g.colour, 7) || !/^#[0-9a-f]{6}$/i.test(g.colour)) return null;
    groups.push({ name: g.name, colour: g.colour });
  }
  for (const v of raw.items) {
    if (!isRecord(v) || !number(v.id, 2147483647, 1) || ids.has(v.id) || !text(v.note, 180) || !number(v.tier, 5, -1)) return null;
    ids.add(v.id);
    items.push({ id: v.id, note: v.note, tier: v.tier });
  }
  return { key: raw.key, title: raw.title, items, groups, design: raw.design };
}
export function question(raw: unknown): Exchange | null {
  if (!isRecord(raw) || !text(raw.account, 200) || !number(raw.now, Number.MAX_SAFE_INTEGER) || !isRecord(raw.known)) return null;
  const known: Record<string, number> = {};
  for (const [key, n] of Object.entries(raw.known)) {
    if (!isKey(key) || !number(n, 2147483647)) return null;
    known[key] = n;
  }
  const result: Exchange = { account: raw.account, now: raw.now, known };
  const e = raw.edit;
  if (e === undefined) return result;
  if (!isRecord(e) || !isKey(e.key) || !number(e.revision, 2147483647) || !number(e.changed, Number.MAX_SAFE_INTEGER)) return null;
  const book = readBook(e.book);
  if (e.book !== null && book?.key !== e.key) return null;
  return { ...result, edit: { key: e.key, book, revision: e.revision, changed: e.changed } };
}

// Three-way merge after a version mismatch. A removal beats a stale edit.
// A concurrent note never cancels a reorder or a tier change.
export function rebase(base: Book | null, mine: Book | null, theirs: Book | null, later = true): Book | null {
  // Older drafts may lack the creation snapshot. Preserve independent fields
  // and additions, using the later edit only where both supplied a value.
  if (!base) {
    if (!mine || !theirs) return mine ?? theirs;
    const common = new Set(theirs.items.map((g) => g.id));
    const neutral = make("", mine.items.filter((g) => common.has(g.id)).map((g) => g.id));
    base = { ...neutral, key: mine.key };
  }
  if (JSON.stringify(base) === JSON.stringify(theirs)) return mine;
  if (!mine || !theirs) return null;
  const take = <T>(was: T, here: T, there: T) => (here === was || (!later && there !== was) ? there : here);
  const byId = (b: Book) => new Map(b.items.map((g) => [g.id, g]));
  const before = byId(base),
    local = byId(mine),
    remote = byId(theirs);
  const order = (b: Book) =>
    b.items
      .filter((g) => before.has(g.id) && local.has(g.id) && remote.has(g.id))
      .map((g) => g.id)
      .join();
  const first = take(order(base), order(mine), order(theirs)) === order(mine) && order(mine) !== order(base) ? mine : theirs;
  const ids = new Set([...first.items, ...(first === mine ? theirs : mine).items].map((g) => g.id));
  const items: Entry[] = [];
  for (const id of ids) {
    const was = before.get(id),
      a = local.get(id),
      b = remote.get(id);
    if (!was) {
      const added = later ? (a ?? b) : (b ?? a);
      if (added) items.push(added);
    } else if (a && b) items.push({ id, tier: take(was.tier, a.tier, b.tier), note: take(was.note, a.note, b.note) });
  }
  const groups = base.groups.map(({ name, colour }, i) => ({
    name: take(name, mine.groups[i]!.name, theirs.groups[i]!.name),
    colour: take(colour, mine.groups[i]!.colour, theirs.groups[i]!.colour),
  }));
  return { key: mine.key, title: take(base.title, mine.title, theirs.title), design: take(base.design, mine.design, theirs.design), groups, items };
}
