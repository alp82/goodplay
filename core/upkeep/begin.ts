import { isJustPutIn, keepTables, settleIn } from "../backup/index.ts";
import type { Database } from "../db/client.ts";
import { migrate } from "../db/migrate.ts";

/**
 * Brings a database up to date before this version works with it. A backup of
 * the version before is the best that can happen first. Where there is none,
 * this one can't make it: it may not know the tables as they are. So it keeps
 * them as they are, and never stands still because of that. A copy that was
 * just put in needs neither, because the file that it came from is still there.
 */
export async function bringUpToDate(sql: Database, { hasBackup, now, log }: { hasBackup: boolean; now: Date; log: (message: string) => void }): Promise<void> {
  const isCopy = await isJustPutIn(sql);
  let kept: string | null = null;
  const applied = await migrate(sql, async (tx) => {
    if (!hasBackup && !isCopy) kept = await keepTables(tx, now);
  });
  if (kept) log(`Nobody has made a backup for this version. The tables as they were are in ${String(kept)} for a week.`);
  for (const name of applied) log(`Applied migration ${name}`);
  if (isCopy) await settleIn(sql);
}
