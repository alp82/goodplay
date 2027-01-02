import { randomBytes } from "node:crypto";
import type { Database } from "../db/client.ts";
import { readyToPublish, readyToShow, type Book } from "../lists.ts";

export function validAddress(token: unknown): token is string {
  return typeof token === "string" && /^[0-9a-f]{48}$/.test(token);
}

// Older clients can still request an unlisted link. Only a client which
// disclosed discovery to the owner can explicitly upgrade it to public.
export async function publish(sql: Database, owner: string, key: string, revision: number, discover = false) {
  const [row] = await sql<
    { book: Book }[]
  >`select book from account_collections where account_id=${owner} and list_id=${key} and revision=${revision} and not blocked`;
  if (!row || !readyToPublish(row.book)) return false;
  const token = randomBytes(24).toString("hex");
  const changed = await sql`update account_collections set public_key=${token}, revision=revision+1,
    book=case when ${discover} then jsonb_set(book,'{audience}','"public"') else book - 'audience' end
    where account_id=${owner} and list_id=${key} and revision=${revision} and not blocked and public_key is null`;
  return changed.count === 1;
}

export async function revoke(sql: Database, owner: string, key: string, token: string) {
  const changed = await sql`update account_collections set public_key=null, revision=revision+1, book=jsonb_set(book,'{audience}','"private"')
    where account_id=${owner} and list_id=${key} and public_key=${token}`;
  return changed.count === 1;
}

export async function takeDown(sql: Database, token: string) {
  if (!validAddress(token)) return false;
  const changed =
    await sql`update account_collections set blocked=true, hidden_key=public_key, public_key=null, revision=revision+1 where public_key=${token}`;
  return changed.count === 1;
}

export async function restoreList(sql: Database, token: string) {
  if (!validAddress(token)) return false;
  const [row] = await sql<{ book: Book; revision: number }[]>`select book,revision from account_collections where hidden_key=${token} and blocked`;
  if (!row || !readyToShow(row.book) || (row.book.audience === "public" && !readyToPublish(row.book))) return false;
  const result =
    await sql`update account_collections set blocked=false, public_key=case when book->>'audience' is distinct from 'private' then hidden_key end,
    hidden_key=null,reports=0,revision=revision+1 where hidden_key=${token} and revision=${row.revision} and blocked`;
  return result.count === 1;
}

export async function recordReport(sql: Database, token: string) {
  const changed = await sql`update account_collections set reports=reports+1,
    blocked=reports>=2, hidden_key=case when reports>=2 then public_key end,
    public_key=case when reports<2 then public_key end, revision=revision+case when reports>=2 then 1 else 0 end
    where public_key=${token} and not blocked`;
  return changed.count === 1;
}

/** Never return the account, private list ID, edit history or other books. */
export async function publicList(sql: Database, token: string) {
  if (!validAddress(token)) return null;
  const [found] = await sql<{ book: Book; revision: number; discovered: boolean }[]>`
    select book-'key'-'audience' as book,revision,coalesce(book->>'audience'='public',false) as discovered from account_collections where public_key=${token} and not blocked`;
  if (!found || !readyToShow(found.book)) return null;
  // Old notes remain in the owner's sync and export only.
  for (const game of found.book.items) game.note = "";
  return found;
}
