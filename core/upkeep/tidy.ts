import { clearTries } from "../accounts/index.ts";
import type { Database } from "../db/client.ts";
import { DAY } from "./schedule.ts";

/** Every value that a source had in the last months is kept, and of older ones the last of each month. */
const ALL_VALUES_FOR = 90 * DAY;
const NOTES_FOR = 400 * DAY;

/** Keeps the tables from growing for ever. Thousands of games get another rating or more reviews every day. */
export async function tidy(sql: Database, now: Date): Promise<Record<string, number>> {
  await clearTries(sql);
  const values = await sql`
    delete from observations o using (
      select id, row_number() over (
        partition by game_id, source, audience, subject, date_trunc('month', ended_at, 'UTC') order by ended_at desc, id desc) as place
      from observations where ended_at < ${new Date(now.getTime() - ALL_VALUES_FOR)}
    ) old
    where o.id = old.id and old.place > 1`;
  const before = new Date(now.getTime() - NOTES_FOR);
  const runs = await sql`delete from upkeep_runs where started_at < ${before}`;
  const imports = await sql`
    delete from imports i where started_at < ${before}
      and exists (select from imports later where later.kind = i.kind and later.state = 'done' and later.id > i.id)`;
  await sql`delete from steam_calls where hour < ${before}`;
  return { "old values": values.count, "old runs": runs.count, "old imports": imports.count };
}
