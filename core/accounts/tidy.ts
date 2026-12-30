import type { Database } from "../db/client.ts";
import { logFailure } from "../log.ts";

const [EVERY, KEEP_TAKEN_BACK] = [10 * 60_000, 90];
let next = 0;

/** Removes what is over, now and then, while somebody signs in. Nobody waits for it. */
export async function tidy(sql: Database, now = Date.now()): Promise<void> {
  if (now < next) return;
  next = now + EVERY;
  try {
    await sql`delete from account_proofs where expires_at < now()`;
    await sql`delete from account_sessions where expires_at < now()`;
    // By then every device has heard that a word was taken back.
    await sql`delete from account_verdicts where verdict is null and changed_at < now() - ${KEEP_TAKEN_BACK} * interval '1 day'`;
    await sql`delete from account_collections where book is null and changed_at < now() - ${KEEP_TAKEN_BACK} * interval '1 day'`;
    await sql`delete from account_states where state is null and changed_at < now() - ${KEEP_TAKEN_BACK} * interval '1 day'`;
    await sql`delete from account_leanings where leaning is null and changed_at < now() - ${KEEP_TAKEN_BACK} * interval '1 day'`;
  } catch (error) {
    logFailure("Tidying up accounts", error);
  }
}

/** On every sign-in, and during upkeep even when nobody signs in. */
export async function clearTries(sql: Database): Promise<void> {
  await clearApps(sql);
  await sql`delete from account_tries where ends_at <= now()`;
}

export async function clearApps(sql: Database) {
  // An expired save must never be applied again. Keep only the hash of its random ID until disconnect.
  await sql`update account_batches set receipt='{}', digest='' where expires_at<=now() and digest<>''`;
  await sql`delete from account_grants where expires_at <= now()`;
  await sql`update account_grants set previous_hash=null, retry_until=null, retry_salt=null where retry_until<=now()`;
  await sql`delete from account_requests where expires_at <= now()`;
  await sql`delete from account_clients where expires_at <= now()`;
}
