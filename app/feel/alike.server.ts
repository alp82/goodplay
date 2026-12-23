import type { Database } from "../../core/db/client.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { WORDS } from "./words.ts";

/** What two games have in common in how they feel, and where the other one goes further. */
export interface Alike {
  both: string[];
  more: string | null;
}

/** So much further apart, on the scale from 0 to 10, is a difference somebody notices. */
const FURTHER = 5;
/** From this score on both games are about it. */
const BOTH = 6;

/** For every one of these games that has a fingerprint, like the game itself: why it is alike. */
export async function alike(sql: Database, gameId: number, others: number[]): Promise<Record<number, Alike>> {
  const feel = await readFeel(sql);
  if (!feel || others.length === 0) return {};
  const { prints, likeness } = feel;
  const families = await sql<{ id: number; judged: number }[]>`
    select game_id as id, judged_game_id as judged from fingerprint_families where game_id = any(${[gameId, ...others]}::int[])`;
  const judged = new Map(families.map((family) => [family.id, family.judged]));
  const rowOf = (id: number) => prints.row.get(judged.get(id) ?? id);
  const own = rowOf(gameId);
  if (own === undefined) return {};
  return Object.fromEntries(others.flatMap((id) => {
    const row = rowOf(id);
    if (row === undefined || row === own) return [];
    const word = (column: number) => WORDS.get(prints.aspects[column]!.address);
    const both = likeness.shared(own, row)
      .filter(({ column }) => word(column)?.byDegree && Math.min(prints.value(own, column)!, prints.value(row, column)!) >= BOTH)
      .slice(0, 2)
      .map(({ column }) => word(column)!.text);
    if (both.length === 0) return [];
    let more: { text: string; worth: number } | null = null;
    prints.aspects.forEach((_, column) => {
      const [here, there] = [prints.value(own, column), prints.value(row, column)];
      const found = word(column);
      if (!found?.byDegree || here === null || there === null || there - here < FURTHER) return;
      const worth = (there - here) * likeness.weights[column]!;
      if (!more || worth > more.worth) more = { text: found.text, worth };
    });
    return [[id, { both, more: (more as { text: string } | null)?.text ?? null }]];
  }));
}

