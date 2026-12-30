import type { Database, Transaction } from "../db/client.ts";
import type { Exchange, Result, Saved, Edit } from "../collection-sync.ts";
import { clockIsBehind } from "../taste/changes.ts";

// Lock the owner before counting or creating anything. Account joins and
// deletion acquire the same lock. Only the authenticated session selects it.
async function put(tx: Transaction, owner: string, edit: Edit, clock: number) {
  const { key, revision, book } = edit;
  const now = Date.now();
  const at = new Date(Math.max(1, Math.min(now, edit.changed + clockIsBehind(clock, now))));
  const [current] = await tx<{ revision: number }[]>`select revision from account_collections where account_id=${owner} and list_id=${key} for update`;
  if ((current?.revision ?? 0) !== revision) return false;
  if (book) {
    const ids = book.items.map((g) => g.id);
    const [missing] = await tx`select from unnest(${ids}::int[]) v(id) where not exists(select from games g where g.id=v.id) limit 1`;
    if (missing) return null;
    const [size] = await tx<
      [{ bytes: number }]
    >`select coalesce(sum(pg_column_size(book)),0)::int as bytes from account_collections where account_id=${owner} and list_id<>${key}`;
    if (size.bytes + Buffer.byteLength(JSON.stringify(book)) > 8_000_000) return null;
  }
  if (!current) {
    if (!book) return true;
    const [full] = await tx`select from account_collections where account_id=${owner} offset 999 limit 1`;
    if (full) return null;
    const [old] = await tx`select from account_lists where account_id=${owner} and forgotten_at >= ${at}`;
    if (old) return false;
    await tx`insert into account_collections(account_id,list_id,revision,book,changed_at) values(${owner},${key},1,${tx.json(book as never)},${at})`;
  } else {
    await tx`update account_collections set revision=revision+1,changed_at=${at},book=${book ? tx.json(book as never) : null},
    public_key=case when ${!!book?.items.length} then public_key end where account_id=${owner} and list_id=${key}`;
  }
  return true;
}
export function exchange(sql: Database, owner: string, q: Exchange): Promise<Result | null> {
  return sql.begin(async (tx) => {
    if (q.account !== owner) return null;
    if (q.edit && !(await tx`select from accounts where id=${owner} for update`).length) return null;
    const accepted = q.edit ? await put(tx, owner, q.edit, q.now) : true;
    if (accepted === null) return null;
    const rows = await tx<Saved[]>`select list_id as key,revision,book,public_key as link,blocked,
    floor(extract(epoch from changed_at)*1000)::float8 as changed from account_collections
    where account_id=${owner} and (revision is distinct from (${tx.json(q.known)}::jsonb->>list_id::text)::int or list_id=${q.edit?.key ?? null})
    order by changed_at desc`;
    // A device can return after the 90-day deletion marker has expired.
    const [{ gone }] = await tx<[{ gone: Record<string, number> }]>`
      select coalesce(jsonb_object_agg(k.key,k.value),'{}') as gone
      from jsonb_each(${tx.json(q.known)}::jsonb) k
      where k.value::int > 0 and not exists
        (select from account_collections where account_id=${owner} and list_id=k.key::uuid)`;
    return { accepted, rows, gone, now: Date.now() };
  });
}
