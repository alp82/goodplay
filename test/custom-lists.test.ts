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
