import { make, MAX_TIERS, identified, type Book, type Entry } from "./lists.ts";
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
  stamp?: string;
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
export type Refusal = "limit" | "linked" | "missing" | "space" | "count" | "size" | "invalid";
export interface Result {
  more?: boolean;
  refused?: Refusal;
  accepted: boolean;
  rows: (Saved & { receipts?: string[] })[];
  gone: Record<string, number>;
  now: number;
}
export const isKey = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const text = (s: unknown, max: number): s is string =>
  typeof s === "string" && s.length <= max && !s.includes(String.fromCharCode(0)) && s.isWellFormed();
const number = (n: unknown, max: number, min = 0): n is number => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;

function readGroups(values: unknown[]) {
  const groups: Book["groups"] = [];
  for (const g of values) {
    if (!isRecord(g) || !text(g.name, 24) || !text(g.colour, 7) || !/^#[0-9a-f]{6}$/i.test(g.colour)) return null;
    const id = g.id ?? String(groups.length);
    if (!(isKey(id) || (typeof id === "string" && /^[0-5]$/.test(id))) || groups.some((v) => v.id === id)) return null;
    groups.push({ id, name: g.name, colour: g.colour });
  }
  return groups;
}

// Copy only fields belonging to the editor. In particular no account or sharing
// information from a saved draft may become part of a public document.
function validAudience(value: unknown) {
  return value === undefined || value === "private" || value === "public" || value === "link";
}
export function readBook(raw: unknown): Book | null {
  if (
    !isRecord(raw) ||
    !isKey(raw.key) ||
    !text(raw.title, 100) ||
    !number(raw.design, 4) ||
    !Array.isArray(raw.groups) ||
    !raw.groups.length ||
    raw.groups.length > MAX_TIERS ||
    !Array.isArray(raw.items)
  )
    return null;
  const groups = readGroups(raw.groups);
  if (!groups) return null;
  const items: Entry[] = [],
    ids = new Set<number>();
  for (const v of raw.items) {
    if (!isRecord(v) || !number(v.id, 2147483647, 1) || ids.has(v.id) || !text(v.note, 180) || !number(v.tier, groups.length - 1, -1)) return null;
    ids.add(v.id);
    items.push({ id: v.id, note: v.note, tier: v.tier });
  }
  const audience = raw.audience;
  if (!validAudience(audience)) return null;
  return { ...(audience ? { audience } : {}), key: raw.key, title: raw.title, items, groups, design: raw.design === 4 ? 1 : raw.design };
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
  if (e.stamp !== undefined && !isKey(e.stamp)) return null;
  const book = readBook(e.book);
  if (e.book !== null && book?.key !== e.key) return null;
  return { ...result, edit: { ...(e.stamp ? { stamp: e.stamp } : {}), key: e.key, book, revision: e.revision, changed: e.changed } };
}

// Compare only surviving tiers so an addition does not count as a reorder.
// Keep new tiers beside their neighbours, including additions below F.
function tierOrder(original: string[], preferred: string[], other: string[]) {
  const shared = original.filter((id) => preferred.includes(id) && other.includes(id));
  const kept = (ids: string[]) => ids.filter((id) => shared.includes(id));
  const first = kept(preferred).join() === shared.join() ? other : preferred;
  const order = kept(first);
  for (const ids of [preferred, other]) {
    let at = 0;
    for (const id of ids) {
      if (order.includes(id)) at = order.indexOf(id) + 1;
      else if (!original.includes(id) && order.length < MAX_TIERS) order.splice(at++, 0, id);
    }
  }
  return order;
}

function mergeTiers(base: Book, mine: Book, theirs: Book, later: boolean, take: (old: string, local: string, remote: string) => string) {
  // Merge by stable identity. Inserting S+ must not change who is in S,
  // even when a second device has just assigned a game to that tier.
  const tiers = (book: Book) => new Map(book.groups.map(identified).map((g) => [g.id, g]));
  const initial = tiers(base),
    left = tiers(mine),
    right = tiers(theirs);
  const preferred = later ? left : right,
    other = later ? right : left;
  const order = tierOrder([...initial.keys()], [...preferred.keys()], [...other.keys()]);
  const groups: Book["groups"] = [];
  for (const id of order) {
    const old = initial.get(id),
      a = left.get(id),
      b = right.get(id);
    if (!old) {
      const group = preferred.get(id) ?? other.get(id);
      if (group) groups.push(group);
    } else if (a && b) groups.push({ id, name: take(old.name, a.name, b.name), colour: take(old.colour, a.colour, b.colour) });
  }
  if (!groups.length) groups.push([...preferred.values()][0]!);
  return groups;
}

const audienceField = (audience: Book["audience"]) => (audience ? { audience } : {});
const tier = (book: Book, entry: Entry) => book.groups[entry.tier]?.id ?? String(entry.tier);

// Three-way merge after a version mismatch. A removal beats a stale edit.
// A concurrent note never cancels a reorder or a tier change.
export function rebase(base: Book | null, mine: Book | null, theirs: Book | null, later = true): Book | null {
  // Older drafts may lack the creation snapshot. Preserve independent fields
  // and additions, using the later edit only where both supplied a value.
  if (!base) {
    if (!mine || !theirs) return mine ?? theirs;
    const common = new Set(theirs.items.map((g) => g.id));
    const neutral = make(
      "",
      mine.items.filter((g) => common.has(g.id)).map((g) => g.id),
    );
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
  const groups = mergeTiers(base, mine, theirs, later, take);
  const index = (id: string) => groups.findIndex((g) => g.id === id);
  const items: Entry[] = [];
  for (const id of ids) {
    const was = before.get(id),
      a = local.get(id),
      b = remote.get(id);
    if (a && b) {
      // Both devices may independently add this game. A blank tier or note
      // on one device must not erase the other device's contribution.
      const prior = was ?? { id, tier: -1, note: "" };
      items.push({ id, tier: index(take(tier(base, prior), tier(mine, a), tier(theirs, b))), note: take(prior.note, a.note, b.note) });
    } else if (!was) {
      const entry = a ?? b;
      if (entry) items.push({ ...entry, tier: index(tier(a ? mine : theirs, entry)) });
    }
  }
  // A concurrent withdrawal must survive an offline content edit.
  const audience = safeAudience(mine, theirs, take(base.audience, mine.audience, theirs.audience));
  return {
    ...audienceField(audience),
    key: mine.key,
    title: take(base.title, mine.title, theirs.title),
    design: take(base.design, mine.design, theirs.design),
    groups,
    items,
  };
}
function safeAudience(mine: Book, theirs: Book, chosen: Book["audience"]) {
  return [mine.audience, theirs.audience].includes("private") ? "private" : chosen;
}
