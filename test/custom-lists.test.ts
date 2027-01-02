import { expect, test } from "vitest";
import { make } from "../core/lists.ts";

test("a list keeps the first position of a repeated game and begins with independent tiers", () => {
  const ids = Array.from({ length: 1000 }, (_, i) => 1000 - i);
  const a = make("One", [...ids, 3, 200]);
  const b = make("One", ids);
  expect(a.key).not.toBe(b.key);
  expect(a.items.map((g) => g.id)).toEqual(ids);
  a.groups[0]!.name = "Best";
  expect(b.groups[0]!.name).toBe("S");
});

import { testDatabase } from "./support/database.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";
import { exchange } from "../core/accounts/collections.ts";
import { readBook, rebase, question } from "../core/collection-sync.ts";
import { writeAccounts, restoreAccounts } from "../core/accounts/backup.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const sql = await testDatabase();
test("only editor fields survive and malformed or oversized entries are refused", () => {
  const a = make("<b>test</b>", [2]);
  expect(readBook({ ...a, public_key: "fake", owner: "somebody" })).toEqual(a);
  expect(readBook({ ...a, title: "a".repeat(101) })).toBeNull();
  expect(readBook({ ...a, items: [...a.items, ...a.items] })).toBeNull();
  expect(readBook({ ...a, items: [{ ...a.items[0], note: "x".repeat(181) }] })).toBeNull();
  expect(question({ known: {}, now: 1, account: "me", edit: { key: a.key, revision: 0, changed: 0, book: make("wrong", []) } })).toBeNull();
});
test("two devices, account isolation, backup, removal and deletion", async () => {
  await loadMadeUpCatalog(sql);
  await sql`insert into accounts(id,email,email_verified) values('one','one@example.com',true),('two','two@example.com',true)`;
  const ids = (await sql<{ id: number }[]>`select id from games order by id limit 4`).map((g) => g.id);
  const base = make("First", ids.slice(0, 2));
  const first = { key: base.key, revision: 0, changed: Date.now(), book: base };
  const q = { known: {}, now: Date.now(), account: "one" };
  expect((await exchange(sql, "one", { ...q, edit: first }))?.accepted).toBe(true);
  expect(await exchange(sql, "two", q)).toBeNull();
  expect((await exchange(sql, "two", { ...q, account: "two", edit: { ...first, revision: 1, book: null } }))?.rows).toEqual([]);
  const left = { ...base, title: "Together", items: [...base.items].reverse() };
  const right = { ...base, items: base.items.map((g) => ({ ...g, note: "<script>say()</script>", tier: 2 })) };
  const answers = await Promise.all([left, right].map((book) => exchange(sql, "one", { ...q, edit: { ...first, book, revision: 1 } })));
  expect(answers.filter((x) => x?.accepted)).toHaveLength(1);
  const merged = rebase(base, answers[0]!.accepted ? right : left, answers.find((x) => !x!.accepted)!.rows[0]!.book)!;
  expect(merged).toEqual({ ...left, items: [...right.items].reverse() });
  await exchange(sql, "one", { ...q, edit: { ...first, revision: 2, book: merged } });
  const dir = await mkdtemp(join(tmpdir(), "lists-"));
  try {
    const file = join(dir, "account.gz");
    await writeAccounts(sql, file);
    await sql`delete from accounts where id='one'`;
    expect(await sql`select * from account_collections`).toHaveLength(0);
    await restoreAccounts(sql, file);
    const saved = (await exchange(sql, "one", q))!.rows[0]!;
    expect(saved.book).toEqual(merged);
    expect(saved.revision).toBeGreaterThan(3);
    await exchange(sql, "one", { ...q, edit: { ...first, revision: saved.revision, book: null } });
    const stale = await exchange(sql, "one", { ...q, edit: { ...first, revision: saved.revision } });
    expect(stale!.accepted).toBe(false);
    expect(stale!.rows[0]!.book).toBeNull();
  } finally {
    await rm(dir, { recursive: true });
  }
}, 60000);

import { publicList, publish, restoreList, revoke, takeDown } from "../core/accounts/shared-lists.ts";
test("sharing only exposes the book. Old, withdrawn, blocked and deleted links stop resolving", async () => {
  const owner = "share";
  await sql`insert into accounts(id,email,email_verified) values(${owner},'share@example.com',true)`;
  const [{ id }] = await sql<[{ id: number }]>`select id from games limit 1`;
  const book = make("</title><script>x</script>", [id]);
  book.items[0]!.note = "https://example.com <b>Hello</b>";
  const q = { account: owner, now: Date.now(), known: {} };
  const edit = { key: book.key, revision: 0, book, changed: q.now };
  const mine = async () => (await exchange(sql, owner, q))!.rows.find((r) => r.key === book.key)!;
  await exchange(sql, owner, { ...q, edit });
  expect(await publish(sql, "two", book.key, 1)).toBe(false);
  expect(await publicList(sql, book.key)).toBeNull();
  expect(await publish(sql, owner, book.key, 1)).toBe(true);
  const token = (await mine()).link!;
  expect(token).toMatch(/^[a-f0-9]{48}$/);
  expect(await publicList(sql, "e".repeat(48))).toBeNull();
  const shown = await publicList(sql, token);
  expect(shown?.book).toEqual({ ...book, key: undefined,items:[{...book.items[0]!,note:""}] });
  expect((await mine()).book?.items[0]?.note).toBe(book.items[0]!.note);
  expect(shown?.book).not.toHaveProperty("key");
  // Only its link leads to it, so nothing else may hear of that.
  expect(shown?.discovered).toBe(false);
  expect(await revoke(sql, "two", book.key, token)).toBe(false);
  expect(await revoke(sql, owner, book.key, token)).toBe(true);
  expect(await publicList(sql, token)).toBeNull();
  expect(await publish(sql, owner, book.key, 1)).toBe(false);
  expect(await publish(sql, owner, book.key, 3)).toBe(true);
  const next = (await mine()).link!;
  expect(next).not.toBe(token);
  expect(await takeDown(sql, next)).toBe(true);
  expect(await publicList(sql, next)).toBeNull();
  expect(await publish(sql, owner, book.key, 5)).toBe(false);
  const other = make("Other", [id]);
  await exchange(sql, owner, { ...q, edit: { ...edit, book: other, key: other.key } });
  await publish(sql, owner, other.key, 1, true);
  const last = (await exchange(sql, owner, q))!.rows.find((r) => r.key === other.key)!.link!;
  expect((await publicList(sql, last))?.discovered).toBe(true);
  await sql`delete from accounts where id=${owner}`;
  expect(await publicList(sql, last)).toBeNull();
});

import { keepIn } from "../app/taste/storage.ts";
import { EMPTY_FORM } from "../core/taste/verdicts.ts";
import { NO_CHANGES } from "../core/taste/changes.ts";

test("an ended visit keeps only unsent work for its owner, and leaving clears it", () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  };
  const link = { account: "one", is: "in" as const, revision: 0, waiting: NO_CHANGES, states: null };
  const form = EMPTY_FORM;
  const key = "goodplay.collections";
  data.set(key, JSON.stringify({ owner: null, rows: [{ key: "one", pending: true }, { key: "two" }] }));
  keepIn(store, { form, link });
  expect(JSON.parse(data.get(key)!).owner).toBe("one");
  keepIn(store, { form, link: { ...link, is: "ended" } });
  expect(data.has(key)).toBe(false);
  data.set(key, JSON.stringify({ owner: null, rows: [{ key: "guest", pending: true }] }));
  keepIn(store, { form, link });
  expect(JSON.parse(data.get(key)!).rows.map((r: { key: string }) => r.key)).toEqual(["one", "guest"]);
  keepIn(store, { form, link: null });
  expect(data.has(key)).toBe(false);
  expect(data.has(key + ".waiting")).toBe(false);
});

import { syncList } from "../core/accounts/list.ts";

test("taking everything back withdraws the link, even when an older device comes back", async () => {
  const owner = "forget";
  await sql`insert into accounts(id,email,email_verified) values(${owner},'forget@example.com',true)`;
  const [{ id }] = await sql<[{ id: number }]>`select id from games limit 1`;
  const book = make("Weekend", [id]);
  const now = Date.now();
  const edit = { key: book.key, revision: 0, changed: now - 1000, book };
  const q = { account: owner, now, known: {} };
  await exchange(sql, owner, { ...q, edit });
  await publish(sql, owner, book.key, 1);
  const link = (await exchange(sql, owner, q))!.rows[0]!.link!;
  expect(await publicList(sql, link)).not.toBeNull();
  await syncList(sql, owner, { account: owner, now, since: 0, changes: { ...NO_CHANGES, forget: { changed: now, base: 0 } } });
  expect(await publicList(sql, link)).toBeNull();
  expect((await exchange(sql, owner, { ...q, edit: { ...edit, revision: 2 } }))!.accepted).toBe(false);
  const stale = (await exchange(sql, owner, q))!.rows[0]!;
  expect(stale.book).toBeNull();
  await sql`delete from account_collections where account_id=${owner}`;
  expect((await exchange(sql, owner, { ...q, known: { [book.key]: stale.revision } }))!.gone[book.key]).toBe(stale.revision);
});

test("taking everything back also forgets the address of a list that reports have hidden", async () => {
  const owner = "hidden";
  await sql`insert into accounts(id,email,email_verified) values(${owner},'hidden@example.com',true)`;
  const [{ id }] = await sql<[{ id: number }]>`select id from games limit 1`;
  const book = make("Weekend", [id]);
  const now = Date.now();
  await exchange(sql, owner, { account: owner, now, known: {}, edit: { key: book.key, revision: 0, changed: now - 1000, book } });
  await publish(sql, owner, book.key, 1);
  const [{ link }] = await sql<[{ link: string }]>`select public_key as link from account_collections where account_id=${owner}`;
  expect(await takeDown(sql, link)).toBe(true);
  await syncList(sql, owner, { account: owner, now, since: 0, changes: { ...NO_CHANGES, forget: { changed: now, base: 0 } } });
  const [row] = await sql`select book,public_key,hidden_key from account_collections where account_id=${owner}`;
  expect(row).toEqual({ book: null, public_key: null, hidden_key: null });
  expect(await restoreList(sql, link)).toBe(false);
});

test("tier insertion and deletion keep assignments through a simultaneous note and rename", () => {
  const base = make("Friday", [1, 2, 3]);
  base.items.forEach((g, i) => (g.tier = i));
  const mine = structuredClone(base);
  mine.groups.splice(1, 1);
  mine.groups.unshift({ id: crypto.randomUUID(), name: "S+", colour: "#ffe677" });
  mine.items[0]!.tier = 1;
  mine.items[1]!.tier = -1;
  const other = structuredClone(base);
  other.groups[0]!.name = "Best";
  other.items[1]!.note = "Keep me";
  other.items[2]!.tier = 0;
  expect(readBook(mine)).toEqual(mine);
  expect(readBook({ ...mine, groups: [...mine.groups, mine.groups[0]] })).toBeNull();
  expect(readBook({ ...mine, groups: mine.groups.slice(0, 1) })).toBeNull();
  for (const result of [rebase(base, mine, other), rebase(base, other, mine)]) {
    expect(result!.groups.map((g) => g.name)).toEqual(["S+", "Best", "B", "C", "D", "F"]);
    expect(result!.items.map((g) => g.tier)).toEqual([1, -1, 1]);
    expect(result!.items[1]!.note).toBe("Keep me");
  }
});

test("an older list opens in Cover grid and keeps its notes, assignments and labels", () => {
  const base = make("Before", [4, 1]);
  base.items[0]!.note = "Again";
  base.items[1]!.tier = 1;
  const legacy = { ...base, design: 4, groups: base.groups.map(({ name, colour }) => ({ name, colour })) };
  expect(readBook(legacy)).toEqual(base);
});

test("reordering tiers survives a rename, another device adding below F and assigning a game", () => {
  const base = make("Friday", [1, 2]);
  base.items[0]!.tier = 1;
  const mine = structuredClone(base);
  mine.groups.unshift(mine.groups.splice(1, 1)[0]!);
  mine.items[0]!.tier = 0;
  const phone = structuredClone(base);
  phone.groups[1]!.name = "Best";
  phone.groups.push({ name: "F−", colour: "#ccbbff", id: crypto.randomUUID() });
  phone.items[1]!.tier = 6;
  for (const merged of [rebase(base, mine, phone, false), rebase(base, phone, mine, true)]) {
    expect(merged!.groups.map((g) => g.name)).toEqual(["Best", "S", "B", "C", "D", "F", "F−"]);
    expect(merged!.items.map((g) => g.tier)).toEqual([0, 6]);
  }
});
test("tier additions stop at ten, including two devices adding at once", () => {
  const base = make("Friday", [1]);
  base.items[0]!.tier = 5;
  const extra = () => ({ id: crypto.randomUUID(), name: "Extra", colour: "#ccbbaa" });
  base.groups.push(extra(), extra(), extra());
  const mine = { ...base, groups: [...base.groups, extra()] };
  const phone = { ...base, groups: [...base.groups, extra()] };
  expect(readBook(mine)).toEqual(mine);
  expect(readBook({ ...mine, groups: [...mine.groups, extra()] })).toBeNull();
  const result = rebase(base, mine, phone, true)!;
  expect(result.groups).toEqual(mine.groups);
  expect(result.items[0]!.tier).toBe(5);
});
