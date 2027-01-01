import { beforeAll, expect, test } from "vitest";
import { make, type Book } from "../core/lists.ts";
import { make as draft } from "../app/lists/model.ts";
import { readBook, rebase } from "../core/collection-sync.ts";
import { exchange } from "../core/accounts/collections.ts";
import { discover } from "../core/accounts/discovery.ts";
import { recordReport, publish, publicList, restoreList, takeDown } from "../core/accounts/shared-lists.ts";
import { testDatabase } from "./support/database.ts";
import { loadMadeUpCatalog } from "../made-up/load.ts";

const newList = (title: string, ids: number[]): Book => ({ ...draft(title, ids), audience: "public" });
const sql = await testDatabase();
beforeAll(async () => {
  await loadMadeUpCatalog(sql);
  await sql`insert into accounts(id,email,email_verified) values('maker','maker@example.com',true),('reader','reader@example.com',true)`;
});
async function save(book: Book, revision = 0) {
  const request = { account: "maker", now: Date.now(), known: {}, edit: { book, key: book.key, revision, changed: Date.now() } };
  const result = await exchange(sql, "maker", request);
  expect(result?.accepted).toBe(true);
  return result!.rows.find((r) => r.key === book.key)!;
}
const matches = async (token: string, game = 1) => (await discover(sql, game, 0)).lists.find((l) => l.token === token);

test("only complete, explicitly public books are discoverable, and an older link stays unlisted", async () => {
  const fresh = draft("Not published", [1]);
  expect(fresh.audience).toBe("private");
  expect((await save(fresh)).link).toBeNull();
  const legacy = make("Earlier", [1]);
  expect((await save(legacy)).link).toBeNull();
  expect(await publish(sql, "maker", legacy.key, 1)).toBe(true);
  const [row] = await sql`select public_key from account_collections where list_id=${legacy.key}`;
  const old = row!.public_key;
  expect(await publicList(sql, old)).toBeTruthy();
  expect(await matches(old)).toBeUndefined();
  expect((await save({ ...legacy, audience: "public" }, 2)).link).toBe(old);
  expect(await matches(old)).toBeTruthy();
  for (const privateBook of [newList("   ", [1]), newList("Empty", []), { ...newList("Mine", [1]), audience: "private" as const }])
    expect((await save(privateBook)).link).toBeNull();
  expect(readBook({ ...legacy, audience: "maybe" })).toBeNull();
});

test("discovery is anonymous, ordered and reflects moves, withdrawal, deletion and moderation immediately", async () => {
  const book = newList("Weekend <b> & 🎮", [2, 1]);
  book.design = 0;
  book.items[0]!.tier = 0;
  book.items[1]!.tier = 1;
  book.items[1]!.note = "Personal note";
  const token = (await save(book)).link!;
  const card = await matches(token);
  expect(card).toMatchObject({ position: 2, tier: "A", count: 2, design: 0, title: book.title });
  expect(Object.keys(card!).sort()).toEqual(["count", "covers", "design", "position", "tier", "title", "token"]);
  expect((await publicList(sql, token))?.book).toEqual({
    title: book.title,
    items: book.items.map((item) => ({ ...item, note: "" })),
    groups: book.groups,
    design: 0,
  });
  expect(await matches(token, 0)).toBeTruthy();
  expect(await takeDown(sql, token)).toBe(true);
  expect(await publicList(sql, token)).toBeNull();
  expect(await matches(token)).toBeUndefined();
  expect(await restoreList(sql, token)).toBe(true);
  expect(await matches(token)).toBeTruthy();
  const moved = { ...book, items: book.items.slice(0, 1) };
  await save(moved, 3);
  expect(await matches(token)).toBeUndefined();
  expect(await matches(token, 2)).toMatchObject({ position: 1 });
  const privateBook = { ...moved, audience: "private" as const };
  await save(privateBook, 4);
  expect(await publicList(sql, token)).toBeNull();
  expect(await matches(token, 0)).toBeUndefined();
  expect(rebase(moved, { ...moved, title: "edited" }, privateBook)?.audience).toBe("private");
  const fresh = (await save(moved, 5)).link!;
  expect(fresh).not.toBe(token);
  await exchange(sql, "maker", {
    account: "maker",
    now: Date.now(),
    known: {},
    edit: { book: null, key: book.key, revision: 6, changed: Date.now() },
  });
  expect(await matches(fresh, 0)).toBeUndefined();
  expect(await publicList(sql, fresh)).toBeNull();
});

test("three counted reports hide a list and a moderator cannot reverse an owner's withdrawal", async () => {
  const book = newList("Report me", [1]);
  const token = (await save(book)).link!;
  await recordReport(sql, token);
  await recordReport(sql, token);
  expect(await matches(token)).toBeTruthy();
  await recordReport(sql, token);
  expect(await publicList(sql, token)).toBeNull();
  expect(await matches(token)).toBeUndefined();
  expect(await publish(sql, "maker", book.key, 2, true)).toBe(false);
  await save({ ...book, audience: "private" }, 2);
  await restoreList(sql, token);
  expect(await publicList(sql, token)).toBeNull();
  expect(await matches(token)).toBeUndefined();
});

test("the public filter covers titles and tier labels while preserving the owner's text", async () => {
  const book = newList("Clean", [1]);
  for (const dirty of [
    { ...book, title: "FAGGOT" },
    { ...book, groups: [{ ...book.groups[0]!, name: "Fotze" }] },
  ]) {
    const changed = { ...dirty, key: crypto.randomUUID() };
    const row = await save(changed);
    expect(row.book).toEqual({ ...changed, audience: "private" });
    expect(row.link).toBeNull();
    expect(await publish(sql, "maker", changed.key, 1)).toBe(false);
  }
});

test("an incomplete saved edit goes back to drafts and filling it in never republishes it", async () => {
  const book = newList("First version", [1]);
  const { link } = await save(book);
  const incomplete = await save({ ...book, title: "" }, 1);
  expect(incomplete.book?.audience).toBe("private");
  expect(await publicList(sql, link!)).toBeNull();
  const next = await save({ ...incomplete.book!, title: "Not ready" }, 2);
  expect(next.link).toBeNull();
});

test("publication requires ranked games and named tiers only on a tier board", async () => {
  const book = { ...newList("Almost", [1, 2]), design: 0 };
  book.items[0]!.tier = 1;
  const unfinished = await save(book);
  expect(unfinished.link).toBeNull();
  expect(await publish(sql, "maker", book.key, 1, true)).toBe(false);
  book.items[1]!.tier = 0;
  book.groups[0]!.name = "  ";
  expect((await save(book, 1)).link).toBeNull();
  book.groups[0]!.name = "Best";
  const complete = await save(book, 2);
  expect(complete.link).toBeTruthy();
  book.items[0]!.tier = -1;
  expect((await save(book, 3)).book?.audience).toBe("private");
  expect(await publicList(sql, complete.link!)).toBeNull();
  expect((await save({ ...book, design: 1 }, 4)).link).toBeTruthy();
});

test("limits on first publication, tenant checks, account removal and pagination", async () => {
  const book = newList("Limit", [1]);
  const edit = { key: book.key, book, revision: 0, changed: Date.now() };
  const q = { account: "maker", now: Date.now(), known: {}, edit };
  expect(await exchange(sql, "reader", q)).toBeNull();
  expect((await exchange(sql, "maker", q, async () => false))?.refused).toBe("limit");
  const token = (await save(book)).link!;
  for (let i = 0; i < 13; i++) await save(newList("List " + i, [1, 2, 3, 4, 5]));
  const first = await discover(sql, 1, 0);
  expect(first.more).toBe(true);
  expect(first.lists).toHaveLength(12);
  expect(first.lists.every((l) => l.count === 5)).toBe(true);
  const rest = await discover(sql, 1, 1);
  expect(rest.lists.some((l) => l.token === token)).toBe(true);
  await sql`delete from accounts where id='maker'`;
  expect((await discover(sql, 0, 0)).lists).toEqual([]);
  expect(await publicList(sql, token)).toBeNull();
});
