import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { make, type Book } from "../core/lists.ts";
import { exchange } from "../core/accounts/collections.ts";
import { publicList, publish, revoke } from "../core/accounts/shared-lists.ts";
import { question, rebase, type Exchange } from "../core/collection-sync.ts";
import { testDatabase } from "./support/database.ts";
import { flush, read, revise, store, visible } from "../app/lists/sync.ts";
import { post } from "../app/lists/ask.ts";

vi.mock("../app/taste/store.ts", () => ({
  ownList: { state: { link: { is: "in", account: "owner" } }, current: () => true, turn: (run: () => unknown) => run() },
}));
vi.mock("../app/lists/ask.ts", () => ({ post: vi.fn<typeof post>() }));

const sql = await testDatabase();
const account = "owner";
const request = (known = {}): Exchange => ({ account, now: Date.now(), known });
const save = (book: Book, revision = 0) => exchange(sql, account, { ...request(), edit: { book, key: book.key, revision, changed: Date.now() } });
const edit = (...books: Book[]) => {
  const shelf = read(account);
  store(revise(shelf, visible(shelf), books));
};
async function reply(body: unknown) {
  const result = await exchange(sql, account, body as Exchange);
  return result ? Response.json(result) : new Response(null, { status: 400 });
}
beforeAll(async () => {
  await sql`insert into accounts(id,email,email_verified) values('owner','owner@example.com',true)`;
  await sql`insert into games(igdb_id,name,slug,type_id,imported_at) select n,'Game '||n,'g'||n,0,now() from generate_series(1,4000)n`;
});
beforeEach(async () => {
  await sql`delete from account_collections`;
  const data = new Map<string, string>();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
  vi.mocked(post).mockReset().mockImplementation(reply);
});
afterEach(() => vi.unstubAllGlobals());

test("losing the first acknowledgement does not overwrite the phone's later title and note", async () => {
  const first = make("Saturday", [1, 2]);
  edit(first);
  vi.mocked(post).mockImplementationOnce(async (body) => {
    await reply(body);
    throw new Error("answer lost");
  });
  expect(await flush()).toBe(false);
  const phone = structuredClone(first);
  phone.title = "Weekend";
  phone.items[0]!.note = "From the phone";
  expect((await save(phone, 1))?.accepted).toBe(true);
  const laptop = structuredClone(first);
  laptop.items[1]!.tier = 2;
  edit(laptop);
  expect(await flush()).toBe(true);
  const saved = (await exchange(sql, account, request()))!.rows[0]!.book!;
  expect(saved.title).toBe("Weekend");
  expect(saved.items[0]!.note).toBe("From the phone");
  expect(saved.items[1]!.tier).toBe(2);
});

test.each([400, 413])("a %i leaves that draft here but does not stop another save", async (status) => {
  const draft = make("Keep me", [1]);
  const small = make("Save me", [2]);
  edit(draft, small);
  vi.mocked(post).mockImplementation(async (body) => ((body as Exchange).edit?.key === draft.key ? new Response(null, { status }) : reply(body)));
  expect(await flush()).toBe(false);
  expect((await exchange(sql, account, request()))!.rows.map((r) => r.book?.title)).toEqual(["Save me"]);
  expect(visible(read(account))).toContainEqual(draft);
  expect(read(account).rows.find((r) => r.key === draft.key)).toHaveProperty("refused");
  expect(vi.mocked(post).mock.calls.filter(([q]) => (q as Exchange).edit?.key === draft.key)).toHaveLength(1);
  vi.mocked(post).mockImplementation(reply);
  edit({ ...draft, title: "Fixed" }, small);
  expect(await flush()).toBe(true);
  expect(read(account).rows.every((r) => !r.pending)).toBe(true);
});

function long(count: number) {
  const book = make(
    "Long",
    Array.from({ length: count }, (_, i) => i + 1),
  );
  for (const item of book.items) item.note = "a".repeat(180);
  return book;
}
test("a compressible account cannot exceed eight million uncompressed bytes", async () => {
  const b = long(3800);
  await sql`insert into account_collections(account_id,list_id,revision,book,changed_at)
    select 'owner',id,1,jsonb_set(${sql.json(b as never)}::jsonb,'{key}',to_jsonb(id)),now()
    from (select gen_random_uuid() id from generate_series(1,9)) s`;
  const result = await save(long(3800));
  expect(result?.refused).toBe("space");
});
test("a new device receives its whole library in bounded replies", async () => {
  for (let i = 0; i < 4; i++) expect((await save(long(2600)))?.accepted).toBe(true);
  const first = await exchange(sql, account, request());
  expect(Buffer.byteLength(JSON.stringify(first))).toBeLessThan(1_100_000);
  expect(await flush()).toBe(true);
  expect(visible(read(account))).toHaveLength(4);
  expect(vi.mocked(post).mock.calls.length).toBeGreaterThan(1);
});
test("a large private list cannot become a large public page", async () => {
  const book = long(1001);
  expect((await save(book))?.accepted).toBe(true);
  expect(await publish(sql, account, book.key, 1)).toBe(false);
});
test("editing a published list cannot bypass the public limit", async () => {
  const book = long(1000);
  await save(book);
  expect(await publish(sql, account, book.key, 1)).toBe(true);
  const token = (await exchange(sql, account, request()))!.rows[0]!.link!;
  book.items.push({ id: 1001, tier: -1, note: "" });
  await save(book, 2);
  expect(!!(await publicList(sql, token))).toBe(false);
});

test("an older draft without a common base keeps edits from both devices", () => {
  const laptop = make("Old title", [1, 2]);
  const phone = { ...make("New title", [1, 3]), key: laptop.key };
  laptop.items[0]!.note = "Laptop";
  phone.items[0]!.tier = 3;
  const merged = rebase(null, laptop, phone, false)!;
  expect(merged.title).toBe("New title");
  expect(merged.items.find((item) => item.id === 1)).toEqual({ id: 1, note: "Laptop", tier: 3 });
  expect(merged.items.map((g) => g.id).sort()).toEqual([1, 2, 3]);
});

test("unknown games and a full library give distinct actionable reasons", async () => {
  expect((await save(make("Missing", [99999])))?.refused).toBe("missing");
  await sql`insert into account_collections(account_id,list_id,revision,changed_at)
    select 'owner',gen_random_uuid(),1,now() from generate_series(1,999)`;
  expect((await save(make("Too many", [1])))?.refused).toBe("count");
});

test("a conflict on the oldest book always returns that book in the first batch", async () => {
  const first = long(2600);
  await save(first);
  await save(long(2600));
  const result = await save(first);
  expect(result?.accepted).toBe(false);
  expect(result?.more).toBe(true);
  expect(result?.rows.map((r) => r.key)).toEqual([first.key]);
});

test("adding or undoing past the link limit leaves the shared book alone", async () => {
  const full = long(1000);
  await save(full);
  await publish(sql, account, full.key, 1);
  await flush();
  const link = read(account).rows[0]!.link!;
  const extra = { id: 1001, tier: -1, note: "" };
  edit({ ...full, items: [...full.items, extra] });
  expect(visible(read(account))[0]!.items).toHaveLength(1000);
  await flush();
  expect(await publicList(sql, link)).toBeTruthy();
});

test("separate additions reaching 1,001 stay local after a merge until the owner revokes", async () => {
  const start = long(999);
  await save(start);
  await publish(sql, account, start.key, 1);
  await flush();
  const link = read(account).rows[0]!.link!;
  const more = (id: number) => ({ ...start, items: [...start.items, { id, tier: -1, note: "" }] });
  edit(more(1000));
  const other = more(1001);
  await save(other, 2);
  expect(await flush()).toBe(false);
  expect((await publicList(sql, link))?.book.items).toHaveLength(1000);
  expect(visible(read(account))[0]!.items).toHaveLength(1001);
  expect(read(account).rows[0]!.refused).toBe("linked");
  expect(await revoke(sql, account, start.key, link)).toBe(true);
  expect(await flush()).toBe(true);
  expect((await exchange(sql, account, request()))!.rows[0]!.book!.items).toHaveLength(1001);
});

function loseReply() {
  vi.mocked(post).mockImplementationOnce(async (body) => {
    const response = await reply(body);
    expect(response.ok).toBe(true);
    throw new Error("reply lost");
  });
}
async function synced() {
  const initial = make("First", [1]);
  edit(initial);
  expect(await flush()).toBe(true);
  return initial;
}
const current = async () => (await exchange(sql, account, request()))!.rows[0]!.book!;
test("a lost update reply followed by a design change keeps the phone's later title", async () => {
  const initial = await synced();
  const laptop = { ...initial, title: "Laptop" };
  edit(laptop);
  loseReply();
  expect(await flush()).toBe(false);
  await save({ ...initial, title: "Phone" }, 2);
  edit({ ...laptop, design: 3 });
  expect(await flush()).toBe(true);
  expect(await current()).toMatchObject({ title: "Phone", design: 3 });
});

test("a lost game addition followed by a tier change keeps the phone's note", async () => {
  const initial = await synced();
  const laptop = { ...initial, items: [...initial.items, { id: 2, note: "", tier: -1 }] };
  edit(laptop);
  loseReply();
  expect(await flush()).toBe(false);
  const phone = structuredClone(laptop);
  phone.items[1]!.note = "On the train";
  await save(phone, 2);
  laptop.items[1]!.tier = 1;
  edit(laptop);
  expect(await flush()).toBe(true);
  expect((await current()).items[1]).toEqual({ id: 2, note: "On the train", tier: 1 });
});

test("a missed creation then a lost reply uses the creation that actually reached the server", async () => {
  const initial = make("First", [1]);
  edit(initial);
  vi.mocked(post).mockRejectedValueOnce(new Error("offline"));
  expect(await flush()).toBe(false);
  const laptop = { ...initial, title: "Delivered" };
  edit(laptop);
  loseReply();
  expect(await flush()).toBe(false);
  expect((await current()).title).toBe("Delivered");
  await save({ ...initial, title: "Phone" }, 1);
  edit({ ...laptop, design: 0 });
  expect(await flush()).toBe(true);
  expect(await current()).toMatchObject({ title: "Phone", design: 0 });
});

test("a send that never reached the server is still a local edit", async () => {
  const initial = await synced();
  const laptop = { ...initial, title: "Laptop" };
  edit(laptop);
  vi.mocked(post).mockRejectedValueOnce(new Error("offline"));
  expect(await flush()).toBe(false);
  await save({ ...initial, design: 3 }, 1);
  edit({ ...laptop, items: [{ id: 1, tier: 1, note: "" }] });
  expect(await flush()).toBe(true);
  expect(await current()).toMatchObject({ title: "Laptop", design: 3 });
});

test("two devices adding the same new game combine the tier and note independently", () => {
  const base = make("Friday", [1]);
  const a = { ...base, items: [...base.items, { id: 2, tier: 2, note: "" }] };
  const b = { ...base, items: [...base.items, { id: 2, tier: -1, note: "Late" }] };
  for (const later of [true, false]) expect(rebase(base, a, b, later)!.items[1]).toEqual({ id: 2, tier: 2, note: "Late" });
});

test("two tabs on the same origin hold their combined oversized edit and can trim it", async () => {
  const base = long(999);
  await save(base);
  await publish(sql, account, base.key, 1);
  await flush();
  const link = read(account).rows[0]!.link!;
  const add = (id: number) => ({ ...base, items: [...base.items, { id, tier: -1, note: "" }] });
  edit(add(1000));
  store(revise(read(account), [base], [add(1001)]));
  expect(visible(read(account))[0]!.items).toHaveLength(1001);
  expect(await flush()).toBe(false);
  expect((await publicList(sql, link))?.book.items).toHaveLength(999);
  edit(add(1001));
  expect(await flush()).toBe(true);
  expect((await publicList(sql, link))?.book.items).toHaveLength(1000);
});

test("only successful saves leave bounded receipts on the owner's list", async () => {
  const book = make("Weekend", [1]);
  const change = { key: book.key, revision: 0, changed: Date.now(), book };
  expect(question({ ...request(), edit: { ...change, stamp: "invalid" } })).toBeNull();
  const stamps = Array.from({ length: 35 }, () => crypto.randomUUID());
  for (const [revision, stamp] of stamps.entries()) {
    const submission = question({ ...request(), edit: { ...change, revision, stamp } })!;
    expect((await exchange(sql, account, submission))?.accepted).toBe(true);
  }
  const conflict = await exchange(sql, account, { ...request(), edit: { ...change, stamp: crypto.randomUUID() } });
  expect(conflict?.accepted).toBe(false);
  expect(conflict?.rows[0]!.receipts).toEqual(stamps.slice(-32).reverse());
  expect(await publish(sql, account, book.key, stamps.length)).toBe(true);
  const link = (await exchange(sql, account, request()))!.rows[0]!.link!;
  expect(JSON.stringify(await publicList(sql, link))).not.toContain(stamps.at(-1)!);
});

test("a missed receipt still matches when another list's reply brings the newer revision", async () => {
  const other = make("One", [1]),
    base = make("Two", [2]);
  edit(other, base);
  await flush();
  const laptop = { ...base, title: "Laptop" };
  const shelf = read(account),
    before = visible(shelf);
  store(revise(shelf, before, [before[0]!, laptop]));
  loseReply();
  expect(await flush()).toBe(false);
  expect((await save({ ...base, title: "Phone" }, 2))?.accepted).toBe(true);
  edit({ ...other, title: "First in queue" }, { ...laptop, design: 3 });
  expect(await flush()).toBe(true);
  const rows = (await exchange(sql, account, request()))!.rows;
  expect(rows.find((r) => r.key === base.key)?.book).toMatchObject({ title: "Phone", design: 3 });
});
