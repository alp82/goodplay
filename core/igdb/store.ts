import type { Queryable, Transaction } from "../db/client.ts";
import { type Observation, recordObservations, type Subject } from "../scoring/observations.ts";
import { SOURCES } from "../sources.ts";
import { readReleaseDate } from "./dates.ts";
import { ratingOf } from "./ratings.ts";
import { chooseScene } from "./scene.ts";
import { assertGameShape, type IgdbGame, LINK_FIELDS, type Multiplayer } from "./shapes.ts";
import { LANGUAGE_SUPPORT, SHOP_WORDS, type TermEndpoint, UNKNOWN_TO_IGDB } from "./terms.ts";

export type Origin = "igdb" | "made-up";

/** Marks an empty database as real or made-up, and refuses to mix the two. */
export async function claimOrigin(sql: Queryable, origin: Origin): Promise<void> {
  await sql`insert into catalog_origin (origin) values (${origin}) on conflict do nothing`;
  const current = await readOrigin(sql);
  if (current !== origin) {
    throw new Error(
      `This database holds ${current === "igdb" ? "the real catalog" : "made-up data"}, so ${
        origin === "igdb" ? "real" : "made-up"
      } games can't be added to it. Use another database.`,
    );
  }
}

export async function readOrigin(sql: Queryable): Promise<Origin | null> {
  const [row] = await sql<{ origin: Origin }[]>`select origin from catalog_origin`;
  return row?.origin ?? null;
}

export async function storeTerms(tx: Transaction, term: TermEndpoint, rows: Record<string, unknown>[]): Promise<void> {
  const isShop = term.kind === "external-source";
  const values = rows.map((row) => ({
    id: row.id,
    name: typeof row[term.name] === "string" ? row[term.name] : `${term.kind} ${String(row.id)}`,
    slug: isShop ? (SHOP_WORDS.get(row.id as number) ?? String(row[term.name] ?? `igdb source ${String(row.id)}`).toLowerCase()) : (row.slug ?? null),
    url: row.url ?? null,
    details: Object.fromEntries((term.details ?? []).map((field) => [field, row[field] ?? null])),
  }));
  if (isShop) await renameShops(tx);
  await tx`
    insert into terms (kind, id, name, slug, url, details)
    select ${term.kind}, id, name, slug, url, details
    from jsonb_to_recordset(${tx.json(values as never)}) as t(id int, name text, slug text, url text, details jsonb)
    on conflict (kind, id) do update set
      name = excluded.name, url = excluded.url, details = excluded.details,
      slug = case when ${isShop} and excluded.id <> all(${[...SHOP_WORDS.keys()]}::int[]) then coalesce(terms.slug, excluded.slug) else excluded.slug end`;
}

/** A shop that became a source of ours goes by the source's id from then on, and what we have of it follows. */
async function renameShops(tx: Transaction): Promise<void> {
  await tx`
    update external_ids e set source = ours.word
    from jsonb_to_recordset(${tx.json([...SHOP_WORDS].map(([id, word]) => ({ id, word })))}) as ours(id int, word text)
    join terms t on t.kind = 'external-source' and t.id = ours.id and t.slug <> ours.word
    where e.source = t.slug`;
}

/** Stores a page of games with everything that belongs to them, replacing what was there. */
export async function storeGames(tx: Transaction, games: IgdbGame[], at: Date, inconsistent = new Set<number>()): Promise<void> {
  if (games.length === 0) return;
  games.forEach(assertGameShape);
  const stored = await tx<{ id: number; igdb_id: number }[]>`
    insert into games (
      igdb_id, name, slug, summary, type_id, status_id, version_parent_igdb_id, version_title, parent_igdb_id,
      first_release_date, cover_image_id, cover_width, cover_height, url, hypes,
      genre_ids, theme_ids, keyword_ids, mode_ids, perspective_ids, series_ids, franchise_ids, platform_ids,
      similar_igdb_ids, source_updated_at, source_checksum, scene_image_id, scene_kind, scene_width, scene_height,
      multiplayer, voice_language_ids, subtitle_language_ids, interface_language_ids, age_rating_ids,
      imported_at, removed_at)
    select g.*, ${at}::timestamptz, null::timestamptz
    from jsonb_to_recordset(${tx.json(games.map(gameRow))}) as g(
      igdb_id int, name text, slug text, summary text, type_id smallint, status_id smallint,
      version_parent_igdb_id int, version_title text, parent_igdb_id int,
      first_release_date date, cover_image_id text, cover_width int, cover_height int, url text, hypes int,
      genre_ids int[], theme_ids int[], keyword_ids int[], mode_ids int[], perspective_ids int[],
      series_ids int[], franchise_ids int[], platform_ids int[],
      similar_igdb_ids int[], source_updated_at timestamptz, source_checksum text,
      scene_image_id text, scene_kind text, scene_width int, scene_height int,
      multiplayer jsonb, voice_language_ids int[], subtitle_language_ids int[], interface_language_ids int[], age_rating_ids int[])
    on conflict (igdb_id) do update set
      name = excluded.name, slug = excluded.slug, summary = excluded.summary,
      type_id = excluded.type_id, status_id = excluded.status_id,
      version_parent_igdb_id = excluded.version_parent_igdb_id, version_title = excluded.version_title,
      parent_igdb_id = excluded.parent_igdb_id, first_release_date = excluded.first_release_date,
      cover_image_id = excluded.cover_image_id, cover_width = excluded.cover_width, cover_height = excluded.cover_height,
      url = excluded.url, hypes = excluded.hypes,
      genre_ids = excluded.genre_ids, theme_ids = excluded.theme_ids, keyword_ids = excluded.keyword_ids,
      mode_ids = excluded.mode_ids, perspective_ids = excluded.perspective_ids,
      series_ids = excluded.series_ids, franchise_ids = excluded.franchise_ids, platform_ids = excluded.platform_ids,
      similar_igdb_ids = excluded.similar_igdb_ids,
      source_updated_at = excluded.source_updated_at, source_checksum = excluded.source_checksum,
      scene_image_id = excluded.scene_image_id, scene_kind = excluded.scene_kind,
      scene_width = excluded.scene_width, scene_height = excluded.scene_height,
      multiplayer = excluded.multiplayer, voice_language_ids = excluded.voice_language_ids,
      subtitle_language_ids = excluded.subtitle_language_ids, interface_language_ids = excluded.interface_language_ids,
      age_rating_ids = excluded.age_rating_ids,
      imported_at = excluded.imported_at,
      removed_at = null
    returning id, igdb_id`;
  const idOf = new Map(stored.map((row) => [row.igdb_id, row.id]));
  const withId = games.map((game) => ({ game, id: idOf.get(game.id)! }));
  const ids = [...idOf.values()];

  await Promise.all([
    storeLinks(tx, ids, withId),
    storeVideos(tx, ids, withId),
    storeAlternativeNames(tx, ids, withId),
    storeReleases(tx, ids, withId),
    storeCompanies(tx, ids, withId),
    storeWebsites(tx, ids, withId),
    storeExternalIds(tx, ids, withId),
    recordRatings(tx, withId, at, inconsistent),
  ]);
}

interface StoredGame {
  game: IgdbGame;
  id: number;
}

/** Gives stored games their wide picture and touches nothing else about them. Returns how many have one now. */
export async function storeScenes(sql: Queryable, games: IgdbGame[]): Promise<number> {
  games.forEach(assertGameShape);
  const rows = games.map((game) => ({ igdb_id: game.id, ...sceneRow(game) }));
  await sql`
    update games g set
      scene_image_id = s.scene_image_id, scene_kind = s.scene_kind, scene_width = s.scene_width, scene_height = s.scene_height
    from jsonb_to_recordset(${sql.json(rows)}) as s(
      igdb_id int, scene_image_id text, scene_kind text, scene_width int, scene_height int)
    where g.igdb_id = s.igdb_id
      and (g.scene_image_id, g.scene_kind, g.scene_width, g.scene_height)
        is distinct from (s.scene_image_id, s.scene_kind, s.scene_width, s.scene_height)`;
  return rows.filter((row) => row.scene_image_id !== null).length;
}

/** Stores the ratings and followers of games that are in the catalog already, and nothing else about them. Returns how many games those are. */
export async function storeRatings(tx: Transaction, games: IgdbGame[], at: Date, inconsistent: Set<number>): Promise<number> {
  const stored = await tx<{ id: number; igdb_id: number }[]>`
    select id, igdb_id from games where igdb_id = any(${games.map((game) => game.id)}::int[]) and removed_at is null`;
  const idOf = new Map(stored.map((row) => [row.igdb_id, row.id]));
  const known = games.flatMap((game) => {
    const id = idOf.get(game.id);
    return id === undefined ? [] : [{ game, id }];
  });
  await recordRatings(tx, known, at, inconsistent);
  await tx`
    update games g set hypes = r.hypes
    from jsonb_to_recordset(${tx.json(known.map(({ game, id }) => ({ id, hypes: game.hypes ?? 0 })))}) as r(id int, hypes int)
    where g.id = r.id and g.hypes <> r.hypes`;
  return known.length;
}

function sceneRow(game: IgdbGame) {
  const scene = chooseScene(game);
  return {
    scene_image_id: scene?.imageId ?? null,
    scene_kind: scene?.kind ?? null,
    scene_width: scene?.width ?? null,
    scene_height: scene?.height ?? null,
  };
}

function gameRow(game: IgdbGame) {
  return {
    igdb_id: game.id,
    name: game.name ?? `Untitled game ${game.id}`,
    slug: game.slug ?? String(game.id),
    summary: game.summary ?? null,
    type_id: game.game_type ?? 0,
    status_id: game.game_status ?? null,
    version_parent_igdb_id: game.version_parent ?? null,
    version_title: game.version_title ?? null,
    parent_igdb_id: game.parent_game ?? null,
    first_release_date: isoDate(game.first_release_date),
    cover_image_id: game.cover?.image_id ?? null,
    cover_width: game.cover?.width ?? null,
    cover_height: game.cover?.height ?? null,
    url: game.url ?? null,
    hypes: game.hypes ?? 0,
    genre_ids: unique(game.genres),
    theme_ids: unique(game.themes),
    keyword_ids: unique(game.keywords),
    mode_ids: unique(game.game_modes),
    perspective_ids: unique(game.player_perspectives),
    series_ids: unique(game.collections),
    franchise_ids: unique([...(game.franchise === undefined ? [] : [game.franchise]), ...(game.franchises ?? [])]),
    platform_ids: unique(game.platforms),
    similar_igdb_ids: unique(game.similar_games),
    source_updated_at: game.updated_at === undefined ? null : new Date(game.updated_at * 1000).toISOString(),
    source_checksum: game.checksum ?? null,
    ...sceneRow(game),
    multiplayer: (game.multiplayer_modes ?? []).map(saidOfMultiplayer).filter((said) => Object.keys(said).some((field) => field !== "platform")),
    voice_language_ids: languages(game, LANGUAGE_SUPPORT.voices),
    subtitle_language_ids: languages(game, LANGUAGE_SUPPORT.subtitles),
    interface_language_ids: languages(game, LANGUAGE_SUPPORT.interface),
    age_rating_ids: unique((game.age_ratings ?? []).flatMap((rating) => rating.rating_category ?? [])),
  };
}

/** Without the "no" and the 0 that IGDB sends for everything that nobody filled in. */
function saidOfMultiplayer({ id: _, ...said }: Multiplayer & { id: number }): Multiplayer {
  return Object.fromEntries(Object.entries(said).filter(([, value]) => Boolean(value)));
}

function languages(game: IgdbGame, support: number): number[] {
  return unique((game.language_supports ?? []).flatMap((said) => (said.language_support_type === support ? (said.language ?? []) : [])));
}

/**
 * IGDB's own two ratings. `total_rating` is left alone: it mixes both, and
 * would count each of them a second time.
 */
function recordRatings(tx: Transaction, games: StoredGame[], at: Date, inconsistent: Set<number>): Promise<void> {
  const subjects: Subject[] = [];
  const observations: Observation[] = [];
  for (const { game, id } of games) {
    const subject = { gameId: id, subject: String(game.id) };
    for (const audience of ["critics", "players"] as const) {
      const rating = ratingOf(game, audience);
      if (rating === "inconsistent") {
        inconsistent.add(game.id);
        continue;
      }
      subjects.push({ ...subject, only: audience });
      if (rating) observations.push({ ...subject, audience, ...rating, url: game.url ?? SOURCES.igdb.url });
    }
  }
  return recordObservations(tx, "igdb", subjects, observations, at);
}

async function storeLinks(tx: Transaction, ids: number[], games: StoredGame[]): Promise<void> {
  const rows = games.flatMap(({ game, id }) =>
    Object.entries(LINK_FIELDS).flatMap(([field, kind]) =>
      unique(game[field as keyof typeof LINK_FIELDS]).map((target) => ({ game_id: id, kind, target_igdb_id: target })),
    ),
  );
  await tx`delete from game_links where game_id = any(${ids}::int[])`;
  await tx`
    insert into game_links
    select * from jsonb_to_recordset(${tx.json(rows)}) as r(game_id int, kind text, target_igdb_id int)`;
}

async function storeAlternativeNames(tx: Transaction, ids: number[], games: StoredGame[]): Promise<void> {
  const rows = games.flatMap(({ game, id }) => [
    ...(game.alternative_names ?? []).map((entry) => ({ game_id: id, name: entry.name, comment: entry.comment ?? null })),
    ...(game.game_localizations ?? []).map((entry) => ({ game_id: id, name: entry.name, comment: "Localized title" })),
  ]);
  await tx`delete from alternative_names where game_id = any(${ids}::int[])`;
  await tx`
    insert into alternative_names
    select * from jsonb_to_recordset(${tx.json(rows.filter((row) => row.name))}) as r(game_id int, name text, comment text)`;
}

async function storeReleases(tx: Transaction, ids: number[], games: StoredGame[]): Promise<void> {
  const rows = games.flatMap(({ game, id }) =>
    (game.release_dates ?? []).map((release) => ({
      igdb_id: release.id,
      game_id: id,
      platform_id: release.platform ?? null,
      region_id: release.release_region ?? null,
      status_id: release.status ?? null,
      ...readReleaseDate(release),
    })),
  );
  await tx`delete from releases where game_id = any(${ids}::int[])`;
  // A release can move from one game to another, whose page is stored first.
  await tx`
    insert into releases
    select * from jsonb_to_recordset(${tx.json(rows)}) as r(
      igdb_id int, game_id int, platform_id int, region_id int, status_id int, date date, precision text, label text)
    on conflict (igdb_id) do update set
      game_id = excluded.game_id, platform_id = excluded.platform_id, region_id = excluded.region_id,
      status_id = excluded.status_id, date = excluded.date, precision = excluded.precision, label = excluded.label`;
}

async function storeCompanies(tx: Transaction, ids: number[], games: StoredGame[]): Promise<void> {
  const rows = games.flatMap(({ game, id }) =>
    (game.involved_companies ?? [])
      .filter((entry) => entry.company !== undefined)
      .map((entry) => ({
        game_id: id,
        company_id: entry.company,
        developer: entry.developer ?? false,
        publisher: entry.publisher ?? false,
        porting: entry.porting ?? false,
        supporting: entry.supporting ?? false,
      })),
  );
  await tx`delete from game_companies where game_id = any(${ids}::int[])`;
  await tx`
    insert into game_companies
    select game_id, company_id, bool_or(developer), bool_or(publisher), bool_or(porting), bool_or(supporting)
    from jsonb_to_recordset(${tx.json(rows as never)}) as r(
      game_id int, company_id int, developer boolean, publisher boolean, porting boolean, supporting boolean)
    group by game_id, company_id`;
}

async function storeWebsites(tx: Transaction, ids: number[], games: StoredGame[]): Promise<void> {
  const rows = games.flatMap(({ game, id }) =>
    (game.websites ?? [])
      .filter((entry) => isWebUrl(entry.url))
      .map((entry) => ({ game_id: id, type_id: entry.type ?? null, url: entry.url, trusted: entry.trusted ?? false })),
  );
  await tx`delete from websites where game_id = any(${ids}::int[])`;
  await tx`
    insert into websites
    select * from jsonb_to_recordset(${tx.json(rows as never)}) as r(game_id int, type_id int, url text, trusted boolean)`;
}

/**
 * Keeps the rows a person has decided on, whatever IGDB sends, and those of
 * sources that IGDB doesn't know. The rest is replaced, and a new link starts
 * without a decision.
 */
async function storeExternalIds(tx: Transaction, ids: number[], games: StoredGame[]): Promise<void> {
  const rows = games.flatMap(({ game, id }) =>
    (game.external_games ?? [])
      .filter((entry) => entry.uid && entry.external_game_source !== undefined)
      .map((entry) => ({
        game_id: id,
        source_id: entry.external_game_source,
        external_id: entry.uid,
        url: isWebUrl(entry.url) ? entry.url : null,
        platform_id: entry.platform ?? null,
      })),
  );
  await tx`
    with sent as (
      select distinct on (r.game_id, source, r.external_id)
        r.game_id, coalesce(t.slug, 'igdb source ' || r.source_id) as source, r.external_id, r.url, r.platform_id
      from jsonb_to_recordset(${tx.json(rows as never)}) as r(
        game_id int, source_id int, external_id text, url text, platform_id int)
      left join terms t on t.kind = 'external-source' and t.id = r.source_id
      order by r.game_id, source, r.external_id, r.url nulls last
    ), gone as (
      delete from external_ids e
      where e.game_id = any(${ids}::int[]) and e.decided_by is distinct from 'person' and e.source <> all(${UNKNOWN_TO_IGDB}::text[])
        and not exists (
          select from sent s
          where s.game_id = e.game_id and s.source = e.source and s.external_id = e.external_id)
    )
    insert into external_ids (game_id, source, external_id, url, platform_id)
    select * from sent
    on conflict (game_id, source, external_id) do update set url = excluded.url, platform_id = excluded.platform_id
    where (external_ids.url, external_ids.platform_id) is distinct from (excluded.url, excluded.platform_id)`;
}

function unique(values: number[] | undefined): number[] {
  return values ? [...new Set(values)] : [];
}

function isoDate(seconds: number | undefined): string | null {
  return seconds === undefined ? null : new Date(seconds * 1000).toISOString().slice(0, 10);
}

/** Links end up in href attributes, so only web addresses are kept. */
function isWebUrl(url: string | undefined): url is string {
  return url !== undefined && /^https?:\/\//i.test(url);
}

async function storeVideos(tx: Transaction, ids: number[], rows: { id: number; game: IgdbGame }[]) {
  const links = rows.flatMap(({ id, game }) => (game.videos ?? []).flatMap(({ name, video_id }) =>
    video_id && /^[\w-]{11}$/.test(video_id) ? [{ game_id: id, video_id, label: name ?? "" }] : []));
  if (!links.length) {
    await tx`delete from game_videos where language is null and game_id = any(${ids}::int[])`;
    return;
  }
  const linksTable = tx`jsonb_to_recordset(${tx.json(links)}) as v(game_id int, video_id text, label text)`;
  await tx`delete from game_videos g where language is null and game_id = any(${ids}::int[])
    and not exists (select from ${linksTable} where v.game_id=g.game_id and v.video_id=g.video_id)`;
  await tx`insert into game_videos(game_id,video_id,label)
    select game_id, video_id, min(label) from ${linksTable} group by game_id, video_id
    on conflict(game_id,video_id) do update set label=excluded.label, language=null
    where game_videos.label is distinct from excluded.label`;
}
