import type { Database } from "../db/client.ts";
import { NOTICED } from "./fingerprints.ts";
import { readFeel } from "./memory.ts";
import type { Degree } from "./query.ts";
import { GRANTED, grantsOf, type Wish } from "./wishes.ts";

/** What games have to be to be meant by a text. */
export interface Asked {
  more: { address: string; degree: Degree | null }[];
  less: { address: string; degree: Degree | null }[];
  never: { address: string }[];
}

/** A game that is meant is about what was asked for. With several wishes that holds for all of them together, and none is ignored. */
const ABOUT = 0.8;

/**
 * All games that are what somebody asks for, in no order, and how well each
 * fits from 0 to 1. A search by feel ranks what comes closest, and this says
 * yes or no: whoever types "dragons" wants those with dragons.
 */
export async function gamesThatAre(sql: Database, { more, less, never }: Asked): Promise<{ ids: number[]; fits: number[] }> {
  const feel = await readFeel(sql);
  const [ids, fits]: [number[], number[]] = [[], []];
  if (!feel) return { ids, fits };
  const { prints } = feel;
  const wishes = [...more.map((one) => ({ ...one, turn: "more" as const })), ...less.map((one) => ({ ...one, turn: "less" as const }))].flatMap(({ address, degree, turn }): Wish[] => {
    const column = prints.column.get(address);
    return column === undefined ? [] : [{ column, turn, degree: prints.aspects[column]!.kind === "score" ? degree : null, weight: 1, before: null }];
  });
  const grants = wishes.map((wish) => grantsOf(feel, wish));
  const refused = never.flatMap(({ address }) => prints.column.get(address) ?? []);
  for (const [gameId, row] of prints.row) {
    if (refused.some((column) => (prints.value(row, column) ?? NOTICED) >= NOTICED)) continue;
    let sum = 0;
    let isMeant = true;
    for (const grant of grants) {
      const own = grant(row);
      isMeant &&= own >= GRANTED;
      sum += own;
    }
    const fit = grants.length === 0 ? 1 : sum / grants.length;
    if (!isMeant || fit < ABOUT) continue;
    ids.push(gameId);
    fits.push(fit);
  }
  return { ids, fits };
}
