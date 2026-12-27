import type { Database } from "../core/db/client.ts";
import type { IgdbGame } from "../core/igdb/shapes.ts";
import { claimOrigin, storeGames, storeTerms } from "../core/igdb/store.ts";
import { EROTIC_THEME, TERM_ENDPOINTS } from "../core/igdb/terms.ts";
import { sureIds } from "../core/matching/counts.ts";
import { type Observation, recordObservations } from "../core/scoring/observations.ts";
import { SOURCES } from "../core/sources.ts";
import { madeUpAppId } from "./catalog.ts";
import { IgdbTables } from "./tables.ts";
import { platformIds, putVocabulary, slugOf, vocabularyIds } from "./vocabulary.ts";

const KEYWORDS = 30_000;
const COMPANIES = 60_000;
const SERIES = 12_000;
const PAGE = 500;

const FIRST = `the dark super last lost star dragon space battle world legend city shadow ancient crystal iron silent
  eternal frozen golden hidden broken crimson hollow wild tiny mega neon pixel royal sacred savage secret stellar
  storm sunken thunder twisted velvet wandering winter burning cosmic cursed deep digital distant endless final
  forgotten grand little magic midnight mystic night ocean phantom rising rogue`.split(/\s+/);
const SECOND = `quest wars adventure hero story island tower dungeon racer knight planet kingdom force hunter escape
  rush saga arena tactics garden empire puzzle simulator chronicles defense survivors blade castle warrior journey
  forest farm runner train witch wizard valley fighter commander dreams echoes factory fall frontier gate harbor heart
  keeper lands machine manor mountain rebellion requiem river road runes shores siege soul squadron station temple trail
  vault voyage zone odyssey protocol paradox pinball soccer golf chess kart football basketball fishing poker`.split(/\s+/);
const SYLLABLES = `ka ro mi ta zen vor lu shi ber dan el fen gar hal is jo kel lor mar nim or pel qua ras sel tor ul
  ven wyn xan yor zil bra cre dri fra gla pri sta tre vek`.split(/\s+/);
const LINKS = ["of the", "of", "and the", "in the", "vs", "beyond the", "under"];

/** Random numbers that are the same on every run, so measurements can be repeated. */
function randomness(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d_2b_79_f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
  return {
    next,
    chance: (share: number) => next() < share,
    whole: (low: number, high: number) => low + Math.floor(next() * (high - low + 1)),
    /** Few low numbers come up often and many high ones rarely, like words or keywords do. */
    skewed: (count: number) => Math.min(Math.floor((count + 1) ** next()), count) - 1,
    bell: (mean: number, deviation: number) =>
      mean + deviation * Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next()),
  };
}

type Random = ReturnType<typeof randomness>;

const pick = <T>(random: Random, list: T[]): T => list[random.whole(0, list.length - 1)]!;
const pickOften = <T>(random: Random, list: T[]): T => list[random.skewed(list.length)]!;
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function invented(random: Random): string {
  return capital(Array.from({ length: random.whole(2, 4) }, () => pick(random, SYLLABLES)).join(""));
}

function title(random: Random): string {
  const words = random.chance(0.45)
    ? [invented(random)]
    : [capital(pickOften(random, FIRST)), capital(pickOften(random, SECOND))];
  if (random.chance(0.3)) words.push(pick(random, LINKS), random.chance(0.5) ? invented(random) : capital(pick(random, SECOND)));
  let name = words.join(" ");
  if (random.chance(0.22)) name += ` ${pickOften(random, ["2", "II", "3", "III", "4", "IV", "5", "2000", "VR", "64"])}`;
  if (random.chance(0.25)) name += `: ${capital(pick(random, SECOND))} ${random.chance(0.5) ? `of ${invented(random)}` : capital(pick(random, FIRST))}`;
  return name;
}

function many(random: Random, low: number, high: number, choose: () => number): number[] {
  return [...new Set(Array.from({ length: random.whole(low, high) }, choose))];
}

const GENRES = vocabularyIds("genres");
// The erotic theme is left to its own small share below.
const THEMES = vocabularyIds("themes").filter((id) => id !== EROTIC_THEME);
const PERSPECTIVES = vocabularyIds("player_perspectives");
const PLATFORMS = [6, 130, 48, 34, 39, 14, 167, 49, 3, 169, 7, 19, 33].filter((id) => platformIds().includes(id));

/** As on IGDB: of a quarter nobody says anything, and of most that others can join nobody says how. */
function company(id: number): Pick<IgdbGame, "game_modes" | "multiplayer_modes"> {
  if (id % 4 === 0) return {};
  if (id % 32 === 1) return { game_modes: [1, 2], multiplayer_modes: [{ id, offlinemax: (id >> 5) % 6, onlinecoop: true, onlinecoopmax: (id >> 5) % 9 }] };
  return { game_modes: id % 8 === 1 ? [1, 2] : [1] };
}

/** What ESRB, PEGI and the USK can say of a game, by the numbers in the vocabulary. */
const SIGNS = [[3, 8, 18], [8, 18], [5, 10, 20], [10], [6, 12]];

/** As on IGDB, boards have rated one in five. */
function ages(id: number): Pick<IgdbGame, "age_ratings"> {
  if (id % 5 !== 0) return {};
  return { age_ratings: SIGNS[(id / 5) % SIGNS.length]!.map((sign, index) => ({ id: id * 3 + index, rating_category: sign })) };
}

/**
 * One generated game. How many games have keywords, ratings, editions and so
 * on is a guess at IGDB's proportions, not a measurement of them.
 */
function generateGame(random: Random, id: number, count: number): IgdbGame {
  const name = title(random);
  // Games are known very unevenly: a few have thousands of votes, most have none.
  const fame = random.next() ** 9;
  const year = random.whole(1982, 2027);
  const date = Date.UTC(year, random.whole(0, 11), random.whole(1, 28)) / 1000;
  const kind = random.next();
  const older = () => random.whole(1, Math.max(id - 1, 1));
  const relation: Partial<IgdbGame> =
    id > 100 && kind < 0.05 ? { version_parent: older(), version_title: "Gold Edition" }
    : id > 100 && kind < 0.15 ? { game_type: random.chance(0.8) ? 1 : 2, parent_game: older() }
    : id > 100 && kind < 0.2 ? { game_type: pick(random, [8, 9, 11]), parent_game: older() }
    : kind < 0.23 ? { game_type: 3 }
    : { game_type: 0 };
  const game: IgdbGame = {
    id, name,
    slug: `${slugOf(name)}--${id}`,
    url: `https://example.com/generated-games/${id}`,
    game_type: 0,
    ...relation,
    summary: `A generated entry for load tests. ${name} doesn't exist.`,
    genres: many(random, 0, 3, () => pickOften(random, GENRES)),
    themes: random.chance(0.02) ? [42] : many(random, 0, 3, () => pickOften(random, THEMES)),
    keywords: random.chance(0.6) ? many(random, 1, 12, () => random.skewed(KEYWORDS) + 1) : [],
    player_perspectives: random.chance(0.5) ? [pickOften(random, PERSPECTIVES)] : [],
    ...company(id),
    ...ages(id),
    platforms: many(random, 1, 4, () => pickOften(random, PLATFORMS)),
    hypes: Math.floor(fame * 200),
    first_release_date: date,
    release_dates: [{ id, date, date_format: 0, y: year, platform: 6, release_region: 8, status: 6 }],
    involved_companies: random.chance(0.7)
      ? [{ id, company: random.skewed(COMPANIES) + 1, developer: true, publisher: random.chance(0.5) }]
      : [],
  };
  if (random.chance(0.15)) game.collections = [random.whole(1, SERIES)];
  if (random.chance(0.25)) {
    game.alternative_names = Array.from({ length: random.whole(1, 3) }, (_, index) => ({ id: id * 4 + index, name: title(random) }));
  }
  if (random.chance(0.5)) game.similar_games = many(random, 5, 10, () => random.whole(1, count));
  if (random.chance(0.35)) {
    const uid = madeUpAppId(id);
    game.external_games = [{ id, uid, url: `https://store.steampowered.com/app/${uid}`, external_game_source: 1, platform: 6 }];
  }
  const quality = random.bell(70, 12);
  const rating = () => Math.min(Math.max(quality + random.bell(0, 5), 5), 99);
  if (fame > 0.005) {
    game.rating = rating();
    game.rating_count = 1 + Math.floor(fame * 3000);
  }
  if (fame > 0.02) {
    game.aggregated_rating = rating();
    game.aggregated_rating_count = 1 + Math.floor(fame * 60);
  }
  return game;
}

/**
 * Fills an empty database with generated games, through the same functions
 * that store what IGDB sends. The database is marked as made-up.
 */
export async function generateCatalog(sql: Database, count: number, log: (message: string) => void): Promise<void> {
  const random = randomness(20_261_222);
  await claimOrigin(sql, "made-up");
  const tables = new IgdbTables(0);
  putVocabulary(tables);
  const generated: Record<string, [count: number, name: (id: number) => string]> = {
    keywords: [KEYWORDS, () => `${pick(random, FIRST)} ${invented(random).toLowerCase()}`],
    companies: [COMPANIES, () => `${invented(random)} ${pick(random, ["Games", "Studio", "Interactive", "Soft"])}`],
    collections: [SERIES, () => `${invented(random)} ${capital(pick(random, SECOND))}`],
  };
  for (const term of TERM_ENDPOINTS) {
    const extra = generated[term.endpoint];
    const rows = extra
      ? Array.from({ length: extra[0] }, (_, index) => {
          const name = extra[1](index + 1);
          return { id: index + 1, name, slug: `${slugOf(name)}-${index + 1}`, url: "https://example.com/generated" };
        })
      : [...tables.table(term.endpoint).values()];
    for (let start = 0; start < rows.length; start += 5000) {
      await sql.begin((tx) => storeTerms(tx, term, rows.slice(start, start + 5000)));
    }
  }

  const at = new Date();
  let reported = performance.now();
  // Two pages at a time: the generator and Postgres then share the work of two processors.
  for (let from = 1; from <= count; from += PAGE * 2) {
    const pages = [from, from + PAGE].map((first) =>
      Array.from({ length: Math.max(Math.min(PAGE, count - first + 1), 0) }, (_, index) => generateGame(random, first + index, count)),
    );
    await Promise.all(pages.map((games) => sql.begin((tx) => storeGames(tx, games, at))));
    if (performance.now() - reported > 5000) {
      reported = performance.now();
      log(`generated ${from + PAGE * 2 - 1} of ${count} games`);
    }
  }
  await sql`analyze`;
}

/** Gives a share of the matched games Steam totals, without asking anyone. */
export async function generateSteamTotals(sql: Database): Promise<number> {
  const random = randomness(7);
  const apps = await sql<{ game_id: number; external_id: string; rating: number | null; votes: number }[]>`
    select e.game_id, e.external_id, o.raw_value as rating, coalesce(o.vote_count, 0) as votes
    from ${sureIds(sql, "steam")} e
    left join observations o on o.game_id = e.game_id and o.source = 'igdb' and o.audience = 'players'
    order by e.game_id`;
  const observations = apps
    .filter((app) => app.votes > 0 || random.chance(0.6))
    .map((app): Observation => {
      const votes = 1 + app.votes * 40 + Math.floor(random.next() ** 6 * 4000);
      const share = Math.min(Math.max((app.rating ?? random.bell(70, 12)) + 8 + random.bell(0, 6), 2), 99) / 100;
      return {
        gameId: app.game_id, audience: "players", subject: app.external_id,
        rawValue: Math.round(votes * share), voteCount: votes, url: SOURCES.steam.matches.page(app.external_id),
      };
    });
  for (let start = 0; start < observations.length; start += 5000) {
    const batch = observations.slice(start, start + 5000);
    await sql.begin((tx) =>
      recordObservations(tx, "steam", batch.map(({ gameId, subject }) => ({ gameId, subject })), batch, new Date()),
    );
  }
  return observations.length;
}
