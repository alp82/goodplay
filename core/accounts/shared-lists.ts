import { randomBytes } from "node:crypto";
import type { Database } from "../db/client.ts";
import { SHARED_GAMES, type Book } from "../lists.ts";

export function validAddress(token: unknown): token is string {
  return typeof token === "string" && /^[0-9a-f]{48}$/.test(token);
}

/** Publishing must refer to the revision just seen, including its notes.
 * Revoking addresses one specific link, even while other edits are waiting. */
export async function publish(sql: Database, owner: string, key: string, revision: number) {
  const token = randomBytes(24).toString("hex");
  const changed = await sql`update account_collections set public_key=${token}, revision=revision+1
    where account_id=${owner} and list_id=${key} and revision=${revision} and not blocked and public_key is null
    and jsonb_array_length(book->'items') between 1 and ${SHARED_GAMES}`;
  return changed.count === 1;
}

export async function revoke(sql: Database, owner: string, key: string, token: string) {
  const changed = await sql`update account_collections set public_key=null, revision=revision+1
    where account_id=${owner} and list_id=${key} and public_key=${token}`;
  return changed.count === 1;
}

export async function takeDown(sql: Database, token: string) {
  if (!validAddress(token)) return false;
  const changed = await sql`update account_collections set blocked=true, public_key=null, revision=revision+1 where public_key=${token}`;
  return changed.count === 1;
}

/** Never return the account, private list ID, edit history or other books. */
export async function publicList(sql: Database, token: string) {
  if (!validAddress(token)) return null;
  const [found] = await sql<{ book: Omit<Book, "key">; revision: number }[]>`
    select book-'key' as book,revision from account_collections where public_key=${token} and not blocked
      and jsonb_array_length(book->'items') between 1 and ${SHARED_GAMES}`;
  return found ?? null;
}
