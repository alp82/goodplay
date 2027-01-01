import { randomBytes } from "node:crypto";
import { readyToShow, readyToPublish } from "../lists.ts";
import type { Database, Transaction } from "../db/client.ts";
import type { Exchange, Result, Saved, Edit, Refusal } from "../collection-sync.ts";
import { clockIsBehind } from "../taste/changes.ts";

type Allow = (tx: Transaction) => Promise<boolean>;
interface Current {
  revision: number;
  blocked: boolean;
  link: string | null;
  listed: boolean;
}

async function access(tx: Transaction, current: Current | undefined, book: Edit["book"], allow?: Allow) {
  if (!book || !readyToShow(book) || current?.blocked || book.audience === "private") return null;
  const link = current?.link ?? null;
  if (book.audience !== "public") return link;
  if ((!link || !current?.listed) && allow && !(await allow(tx))) return "limit";
  return link ?? randomBytes(24).toString("hex");
}

// Lock the owner before counting or creating anything. Account joins and
// deletion acquire the same lock. Only the authenticated session selects it.
async function put(tx: Transaction, owner: string, edit: Edit, clock: number, allow?: Allow): Promise<boolean | Refusal> {
  const { key, revision } = edit;
  // A list shown as a draft must still be a draft when the owner fills it in.
  const book = edit.book?.audience === "public" && !readyToPublish(edit.book) ? { ...edit.book, audience: "private" as const } : edit.book;
  const receipt = edit.stamp ?? null;
  const now = Date.now();
  const at = new Date(Math.max(1, Math.min(now, edit.changed + clockIsBehind(clock, now))));
  const [current] = await tx<
    Current[]
  >`select revision,blocked,public_key as link,book->>'audience'='public' as listed from account_collections where account_id=${owner} and list_id=${key} for update`;
  if ((current?.revision ?? 0) !== revision) return false;
  if (book) {
    const ids = book.items.map((g) => g.id);
    const [missing] = await tx`select from unnest(${ids}::int[]) v(id) where not exists(select from games g where g.id=v.id) limit 1`;
    if (missing) return "missing";
    const [over] = await tx`select 1 from account_collections where account_id=${owner} and list_id<>${key}
      having coalesce(sum(book_bytes),0) + octet_length(${tx.json(book as never)}::jsonb::text) > 8000000`;
    if (over) return "space";
  }
  const link = await access(tx, current, book, allow);
  if (link === "limit") return "limit";
  if (!current) {
    if (!book) return true;
    const [full] = await tx`select from account_collections where account_id=${owner} offset 998 limit 1`;
    if (full) return "count";
    const [old] = await tx`select from account_lists where account_id=${owner} and forgotten_at >= ${at}`;
    if (old) return false;
    await tx`insert into account_collections(account_id,list_id,revision,book,public_key,changed_at,receipts)
      values(${owner},${key},1,${tx.json(book as never)},${link},${at},array_remove(array[${receipt}::uuid],null))`;
  } else {
    await tx`update account_collections set revision=revision+1,changed_at=${at},book=${book ? tx.json(book as never) : null},
    receipts=case when ${receipt}::uuid is null then receipts else array_prepend(${receipt}::uuid,receipts[1:31]) end,
    public_key=${link},hidden_key=case when ${!!book} then hidden_key end where account_id=${owner} and list_id=${key}`;
  }
  return true;
}
export function exchange(sql: Database, owner: string, q: Exchange, allow?: Allow): Promise<Result | null> {
  return sql.begin(async (tx) => {
    if (q.account !== owner) return null;
    if (q.edit && !(await tx`select from accounts where id=${owner} for update`).length) return null;
    const accepted = q.edit ? await put(tx, owner, q.edit, q.now, allow) : true;
    if (typeof accepted === "string") return { accepted: false, refused: accepted, rows: [], gone: {}, now: Date.now() };
    const { rows, more } = await page(tx, owner, q);
    // A device can return after the 90-day deletion marker has expired.
    const [{ gone }] = await tx<[{ gone: Record<string, number> }]>`
      select coalesce(jsonb_object_agg(k.key,k.value),'{}') as gone
      from jsonb_each(${tx.json(q.known)}::jsonb) k
      where k.value::int > 0 and not exists
        (select from account_collections where account_id=${owner} and list_id=k.key::uuid)`;
    return { accepted, rows, more, gone, now: Date.now() };
  });
}

// Sort only metadata. Always reply about the submitted revision first, even for
// a single book near the request limit. The next request knows these revisions.
async function page(tx: Transaction, owner: string, q: Exchange) {
  const submitted = q.edit?.key ?? null;
  const rows = await tx<(Saved & { total: number; receipts: string[] })[]>`
    with due as (
      select list_id, row_number() over w as pos, count(*) over ()::int as total,
        sum(book_bytes + 256 + cardinality(receipts)*40) over w as bytes
      from account_collections
      where account_id=${owner} and (revision is distinct from (${tx.json(q.known)}::jsonb->>list_id::text)::int or list_id=${submitted})
      window w as (order by (list_id=${submitted}) desc, changed_at desc, list_id)
    )
    select list_id as key, revision, book, public_key as link, blocked, total, receipts,
      floor(extract(epoch from changed_at)*1000)::float8 as changed
    from due join account_collections using (list_id)
    where account_id=${owner} and (pos=1 or bytes<=1000000) order by pos`;
  return { rows: rows.map(({ total, ...row }) => row), more: rows.length < (rows[0]?.total ?? 0) };
}
