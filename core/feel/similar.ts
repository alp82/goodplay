import { normalizeName } from "../catalog/names.ts";
import type { Database } from "../db/client.ts";
import { GAME_STATUS } from "../igdb/terms.ts";
import { SAME_BASE, SAME_GAME } from "../similarity/rebuild.ts";
import { type SimilarGame, SUGGESTED } from "../similarity/similar.ts";
import type { Feel } from "./memory.ts";
import { tellShared } from "./shared.ts";

/** A suggestion, with what both games have in common by their fingerprints. */
export interface SuggestedGame extends SimilarGame {
  /** Traits from the list. Empty for a suggestion that comes from IGDB's terms alone. */
  inCommon: { address: string; label: string }[];
}

const IN_COMMON = 3;
/** From so many points on, a game feels alike enough to be suggested for that alone. */
const ALIKE = 60;
/** Below this, two games feel different, whatever IGDB's terms say. */
const DIFFERENT = 35;
/** Sharing a series, a developer or rare terms puts a game ahead by as much as a small step in how it feels. */
const TERMS_BONUS = 6;
/** Nobody feels a smaller difference in points. Among such games the better known one comes first. */
const NOTICEABLE = 5;
/**
 * How alike the suggestions by terms usually turn out to be once both games are
 * judged, by their place in the list. A game that nobody has judged yet counts
 * as much as others at its place.
 */
const USUALLY = [82, 78, 66, 61, 59, 56, 54, 52, 51, 50, 49, 48];
/** A list shorter than this is filled with the games that come closest. */
const SHORT = 8;
const LONGLIST = 60;
/** With fewer scores, a list can't tell how alike two games are. The invented one of the demo has a handful. */
const LEAST_SCORES = 20;

/**
 * Suggestions for a game's page. Where both games have a fingerprint, how they
 * feel decides. Suggestions by terms that nobody has judged yet stand between
 * them, at the place that such a suggestion usually deserves. Without a
 * fingerprint, or before any was read, the list stays as it was, so no game
 * loses its suggestions.
 */
export async function suggestGames(sql: Database, feel: Feel | null, gameId: number, byTerms: SimilarGame[]): Promise<SuggestedGame[]> {
  const asBefore = byTerms.map((game) => ({ ...game, inCommon: [] }));
  if (!feel || feel.prints.aspects.filter(({ kind }) => kind === "score").length < LEAST_SCORES) return asBefore;
  const { prints, likeness } = feel;
  const families = await sql<{ id: number; judged: number }[]>`
    select game_id as id, judged_game_id as judged from fingerprint_families where game_id = any(${[gameId, ...byTerms.map(({ id }) => id)]}::int[])`;
  const judged = new Map(families.map((family) => [family.id, family.judged]));
  const rowOf = (id: number) => prints.row.get(judged.get(id) ?? id);
  const row = rowOf(gameId);
  if (row === undefined) return asBefore;

  const all = likeness.withAll(row);
  // Only the closest can get onto the list, so nothing is worked out for the others. The game itself is among them.
  const farthest = all.toSorted()[Math.max(0, all.length - LONGLIST - 1)]!;
  const terms = new Map(byTerms.flatMap((game) => {
    const other = rowOf(game.id);
    return other === undefined ? [] : [[other, game] as const];
  }));
  const judgedOnes = [...prints.row.values()].filter((other) => all[other]! >= farthest || terms.has(other)).flatMap((other) => {
    const [one, known] = [all[other]!, terms.get(other)];
    const points = likeness.points(one) + (known ? TERMS_BONUS : 0);
    return other === row ? [] : [{ row: other as number | null, id: known?.id ?? prints.gameIds[other]!, reasons: known?.reasons ?? [], points, fits: points >= (known ? DIFFERENT : ALIKE) }];
  });
  const unjudged = byTerms.flatMap((game, place) => (rowOf(game.id) === undefined ? [{ row: null, ...game, points: USUALLY[place] ?? USUALLY.at(-1)!, fits: true }] : []));
  const closest = [...judgedOnes, ...unjudged]
    .toSorted((a, b) => Number(b.fits) - Number(a.fits) || b.points - a.points || a.id - b.id)
    .slice(0, LONGLIST);
  const facts = await readFacts(sql, gameId, closest.map(({ id }) => id));
  const own = facts.get(gameId);
  if (!own) return asBefore;
  const step = (points: number) => Math.round(points / NOTICEABLE);
  const candidates = closest
    .flatMap((one) => {
      const game = facts.get(one.id);
      return game?.suggestable && (own.erotic || !game.erotic) ? [{ ...one, game }] : [];
    })
    .toSorted((a, b) => Number(b.fits) - Number(a.fits) || step(b.points) - step(a.points) || b.game.popularity - a.game.popularity || a.id - b.id);

  const suggested: SuggestedGame[] = [];
  const series = new Map<string, number>();
  const taken = new Set([own.name]);
  for (const { row: other, id, reasons, fits, game } of candidates) {
    if (suggested.length >= (fits ? SUGGESTED.count : SHORT)) break;
    if (taken.has(game.name)) continue;
    if (game.series.some((name) => (series.get(name) ?? 0) >= SUGGESTED.perSeries)) continue;
    for (const name of game.series) series.set(name, (series.get(name) ?? 0) + 1);
    taken.add(game.name);
    const inCommon = other === null ? [] : tellShared(feel, [row], other, { count: IN_COMMON }).map((column) => prints.aspects[column]!);
    suggested.push({ id, reasons, inCommon });
  }
  return suggested.length > 0 ? suggested : asBefore;
}

interface Facts {
  name: string;
  series: string[];
  popularity: number;
  erotic: boolean;
  suggestable: boolean;
}

/** What decides whether a game may stand in the list. Another version of the first one may not, and an episode of it may. */
async function readFacts(sql: Database, gameId: number, ids: number[]): Promise<Map<number, Facts>> {
  const types = [...SAME_GAME.types, ...SAME_BASE.types];
  const rows = await sql<(Facts & { id: number })[]>`
    with own as (select id, igdb_id, parent_igdb_id, type_id from games where id = ${gameId})
    select g.id, g.name, c.popularity, c.erotic, coalesce(g.status_id <> all(${[GAME_STATUS.cancelled, GAME_STATUS.rumored]}::int[]), true) and not exists (
        select from own
        where g.id <> own.id and (
          (g.parent_igdb_id = own.igdb_id and g.type_id = any(${types}::int[]))
          or (own.parent_igdb_id = g.igdb_id and own.type_id = any(${types}::int[]))
          or (g.parent_igdb_id = own.parent_igdb_id and g.type_id = any(${SAME_GAME.types}::int[]) and own.type_id = any(${SAME_GAME.types}::int[]))
          or exists (
            select from game_links l
            where (l.game_id, l.target_igdb_id) in ((g.id, own.igdb_id), (own.id, g.igdb_id)) and l.kind = any(${[...SAME_GAME.links, ...SAME_BASE.links]}::text[])))
      ) as suggestable,
      array(select 's' || unnest(g.series_ids) union all select 'f' || unnest(g.franchise_ids)) as series
    from games g join catalog c on c.game_id = g.id where g.id = any(${[gameId, ...ids]}::int[])`;
  return new Map(rows.map(({ id, ...facts }) => [id, { ...facts, name: normalizeName(facts.name) }]));
}
