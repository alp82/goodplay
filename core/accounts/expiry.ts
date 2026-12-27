import { open, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { type BackupKind, readLines, writeLines } from "../db/backup.ts";
import type { Database } from "../db/client.ts";

const spare = (folder: string) => join(folder, ".account-space");

/** Leave room to split a mixed snapshot even if the disk fills before the next backup. */
export async function leaveRoom(folder: string, path: string): Promise<void> {
  const size = (await stat(path)).size * 2;
  const file = await open(spare(folder), "a", 0o600);
  try {
    const before = (await file.stat()).size;
    let left = size - before;
    const zeros = Buffer.alloc(65536);
    try {
      while (left > 0) left -= (await file.write(zeros, 0, Math.min(zeros.length, left))).bytesWritten;
      await file.sync();
    } catch (error) {
      // Give a partial extension back to the next backup.
      await file.truncate(before);
      throw error;
    }
  } finally {
    await file.close();
  }
}

interface Person { is: "account"; id: string; steam?: unknown[]; steamRevision?: number }

/** If writing failed, an expired file may still be the only readable copy of a live account.
 * Remove deleted accounts from it without changing its date or making it current again. */
export async function keepSurvivors(sql: Database, folder: string, paths: string[], kind: BackupKind) {
  const live = new Set((await sql<{ id: string }[]>`select id from accounts`).map(({ id }) => id));
  for (const path of paths) {
    let total = 0;
    let kept = 0;
    let hasImports = false;
    try {
      for await (const line of readLines<Person>(path, kind)) {
        total++;
        if (line.steam?.length) hasImports = true;
        if (live.has(line.id)) kept++;
      }
    } catch (error) {
      // A broken gzip cannot restore anyone. A disk that won't answer might still hold a good copy.
      const code = ((error as Error).cause as NodeJS.ErrnoException)?.code;
      if (code && !code.startsWith("Z_")) throw error;
      kept = 0;
    }
    if (!kept) await rm(path);
    else if (kept < total || hasImports) {
      await rm(spare(folder), { force: true });
      const partial = `${path}.filtered.unfinished`;
      const survivors = async function* () {
        for await (const { steam: _, steamRevision: __, ...line } of readLines<Person>(path, kind)) {
          if (live.has(line.id)) yield line;
        }
      };
      await writeLines(partial, kind, survivors(), { mode: 0o600 });
      let checked = 0;
      for await (const line of readLines<Person>(partial, kind)) if (live.has(line.id)) checked++;
      if (checked !== kept) throw new Error("Could not verify the remaining accounts.");
      await rename(partial, path);
    }
  }
}
