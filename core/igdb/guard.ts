import type { Transaction } from "../db/client.ts";
import { Doubt } from "../doubt.ts";
import type { IgdbGame } from "./shapes.ts";
import { UNKNOWN_TO_IGDB } from "./terms.ts";

/** Games on one page that had something or lost it. With fewer, chance is enough to explain it. */
const ENOUGH = 10;
/** IGDB leaves out what is empty, so an answer that breaks looks like games without covers or dates. */
const MOST_LOST = 0.5;
/** People do correct names, but not those of so many games on one page. */
const MOST_RENAMED = 0.2;

/** What a game can have, and how an answer shows it. */
const PARTS = {
  name: (game) => game.name !== undefined,
  summary: (game) => game.summary !== undefined,
  cover: (game) => game.cover !== undefined,
  genres: (game) => has(game.genres),
  platforms: (game) => has(game.platforms),
  keywords: (game) => has(game.keywords),
  "release dates": (game) => has(game.release_dates),
  companies: (game) => has(game.involved_companies),
  websites: (game) => has(game.websites),
  "shop ids": (game) => has(game.external_games),
  "other names": (game) => has(game.alternative_names) || has(game.game_localizations),
  critics: (game) => Boolean(game.aggregated_rating_count),
  players: (game) => Boolean(game.rating_count),
} satisfies Record<string, (game: IgdbGame) => boolean>;

type Part = keyof typeof PARTS;
const has = (list: unknown[] | undefined) => list !== undefined && list.length > 0;

/**
 * Compares a page of games with what we know about them, before any of it is
 * stored. It fails when most of them lost the same thing at once, or when their
 * numbers seem to stand for other games now.
 */
export async function assertStillTheSame(
  tx: Transaction,
  games: IgdbGame[],
  parts = Object.keys(PARTS) as Part[],
): Promise<void> {
  for (const game of games) {
    if (!complete(game.rating, game.rating_count) || !complete(game.aggregated_rating, game.aggregated_rating_count)) {
      throw new Error(`IGDB sent an incomplete rating for game ${game.id}. This page was not stored.`);
    }
  }
  const known = await tx<({ igdb_id: number; old_name: string; old_slug: string } & Record<Part, boolean>)[]>`
    select g.igdb_id, g.name as old_name, g.slug as old_slug, true as name,
      g.summary is not null as summary, g.cover_image_id is not null as cover, g.genre_ids <> '{}' as genres,
      g.platform_ids <> '{}' as platforms, g.keyword_ids <> '{}' as keywords,
      exists (select from releases where game_id = g.id) as "release dates",
      exists (select from game_companies where game_id = g.id) as companies,
      exists (select from websites where game_id = g.id) as websites,
      exists (select from external_ids where game_id = g.id and source <> all(${UNKNOWN_TO_IGDB}::text[]) and decided_by is distinct from 'person') as "shop ids",
      exists (select from alternative_names where game_id = g.id) as "other names",
      exists (select from observations where game_id = g.id and source = 'igdb' and ended_at is null and audience = 'critics') as critics,
      exists (select from observations where game_id = g.id and source = 'igdb' and ended_at is null and audience = 'players') as players
    from games g where g.igdb_id = any(${games.map((game) => game.id)}::int[])`;
  const sent = new Map(games.map((game) => [game.id, game]));
  const pairs = known.flatMap((before) => {
    const now = sent.get(before.igdb_id);
    return now ? [{ before, now }] : [];
  });
  for (const part of parts) {
    const had = pairs.filter(({ before }) => before[part]);
    const lost = had.filter(({ now }) => !PARTS[part](now)).length;
    if (lost >= ENOUGH && lost > had.length * MOST_LOST) {
      const what = part === "critics" || part === "players" ? `ratings from ${part}` : part;
      throw new Doubt(`IGDB sent ${lost} of ${had.length} games without their ${what}. This page was not stored.`);
    }
  }
  const renamed = pairs.filter(({ before, now }) =>
    now.name !== undefined && now.slug !== undefined && now.name !== before.old_name && now.slug !== before.old_slug).length;
  if (renamed >= ENOUGH && renamed > known.length * MOST_RENAMED) {
    throw new Doubt(`${renamed} of ${known.length} games have another name than before. IGDB's numbers may stand for other games now. This page was not stored.`);
  }
}

function complete(value?: number, votes?: number): boolean {
  if (votes === undefined || votes === 0) return value === undefined;
  return Number.isSafeInteger(votes) && votes > 0 && Number.isFinite(value);
}
