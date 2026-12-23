import type { Database } from "../db/client.ts";
import type { Aspect } from "./aspects.ts";
import { pickTelling } from "./correlation.ts";
import { PLENTY } from "./fingerprints.ts";
import { readFeel } from "./memory.ts";

/** One aspect that a game has. */
export interface FeltAspect extends Aspect {
  /** From 1 to 10, in halves. Null for a flag or a choice. */
  score: number | null;
}

/** What one game feels like. */
export interface GameFeel {
  /** The game that was judged, when this is another form of it, such as a port. */
  judged: { id: number; name: string; slug: string } | null;
  /** The handful of scores that make this game what it is, compared with all others. The most telling first. */
  essence: FeltAspect[];
  /** Everything else that it has, in the order of the list. Within a group the strongest first. Groups without anything are left out. */
  groups: { key: string; label: string; aspects: FeltAspect[] }[];
}

const ESSENCE = 6;

/** Null when the game has no fingerprint yet. */
export async function getFeel(sql: Database, gameId: number): Promise<GameFeel | null> {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const [judged] = await sql<{ id: number; name: string; slug: string }[]>`
    select g.id, g.name, g.slug from fingerprint_families f join games g on g.id = f.judged_game_id where f.game_id = ${gameId}`;
  const { prints, likeness } = feel;
  const row = prints.row.get(judged?.id ?? gameId);
  if (row === undefined) return null;
  const felt = prints.aspects.flatMap((aspect, column) => {
    const value = prints.value(row, column);
    return value ? [{ aspect: { ...aspect, score: aspect.kind === "score" ? value : null }, column, value, weight: aspect.kind === "score" && value >= PLENTY ? likeness.standsOut(row, column) : 0 }] : [];
  });
  const essence = pickTelling(prints, felt, { count: ESSENCE, perGroup: 2 });
  const rest = felt.filter((one) => !essence.includes(one)).toSorted((a, b) => b.value - a.value);
  return {
    judged: judged ?? null,
    essence: essence.map(({ aspect }) => aspect),
    groups: prints.list.groups.flatMap(({ key, label }) => {
      const aspects = rest.filter(({ aspect }) => aspect.group.key === key).map(({ aspect }) => aspect);
      return aspects.length > 0 ? [{ key, label, aspects }] : [];
    }),
  };
}
