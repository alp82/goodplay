import type { Database } from "../db/client.ts";
import { checkDefinition } from "./definition.ts";
import { fillQueue, rebuildFamilies } from "./games.ts";
import { storeList, takeTurn } from "./lists.ts";
import { settleGames } from "./settle.ts";

export interface Started {
  version: string;
  queued: number;
  notes: string[];
}

/**
 * Puts a list in place and lines up the games for it. From then on writers get
 * work for this version. Starting it again with other numbers goes on with the
 * answers that are there.
 */
export async function startList(
  sql: Database,
  definition: unknown,
  options: { games: number; twice?: number; now?: Date },
): Promise<Started> {
  const { list, problems, notes } = checkDefinition(definition);
  if (!list) throw new Error(`The list has mistakes, and nothing was changed:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  const now = options.now ?? new Date();
  return takeTurn(sql, async (tx) => {
    await storeList(tx, list.version, definition, now);
    await rebuildFamilies(tx, now);
    const queued = await fillQueue(tx, { version: list.version, games: options.games, twice: options.twice ?? 0, now });
    // How many answers a game needs may have changed.
    await settleGames(tx, list, "all");
    return { version: list.version, queued, notes };
  });
}
