import { type Critics, readCritics } from "../critics/index.ts";
import type { Database } from "../db/client.ts";
import { feelSoFar } from "../feel/memory.ts";
import { suggestGames, type SuggestedGame } from "../feel/similar.ts";
import type { Audience, Source } from "../sources.ts";
import { currentValues } from "../scoring/rebuild.ts";
import type { ScoreState } from "../scoring/score.ts";
import { describeReasons, TERM_KIND } from "../similarity/reason.ts";
import type { SimilarGame } from "../similarity/similar.ts";
import type { Scene } from "../igdb/scene.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { linksToAdd, type NamedLink } from "../wikidata/links.ts";
import { isProgramFile } from "./names.ts";
import { entriesOf, linkedIds, sureIds } from "../matching/counts.ts";
import { type Awards, readAwards } from "../wikidata/awards.ts";
import { readExtras, type SteamExtras } from "../steam/extras.ts";
import { type Offered, readOffered } from "./reader.ts";
import { firstRelease, UNFINISHED } from "./releases.ts";
import { cardColumns, type GameCard } from "./search.ts";
import { readWays, type WayToPlay } from "./ways.ts";
import { allSaid, said } from "./said.ts";

export interface SourceScore {
  source: Source;
  audience: Audience;
  measure: "rating" | "positive-share";
  /** As the source publishes it, on the scale up to `scaleMax`. */
  rawValue: number;
  scaleMax: number;
  votes: number;
  /** What it adds to its side, or null when it has too few votes to count. */
  counted: number | null;
  /** The page at the source, where its reviews are. More than one when the game has several there. */
  urls: string[];
  /** Steam only: what players said in the last 90 days, and those on a Steam Deck. The score has them in the total already. */
  extras?: SteamExtras;
}

export interface FoldedGame {
  id: number;
  name: string;
  kind: "edition" | "addon";
  type: string | null;
  releaseLabel: string | null;
  scoreState: ScoreState | "none";
  combined: number | null;
}

export interface Release {
  label: string;
  platforms: string[];
  region: string | null;
  status: string | null;
}

export interface GamePage {
  game: GameCard & {
    upcoming: boolean;
    summary: string | null;
    igdbUrl: string | null;
    type: string | null;
    status: string | null;
    alternativeNames: string[];
    /** The wide picture that its page stands in front of. About four listed games in ten have none, mostly ones that nobody rated. */
    scene: Scene | null;
  };
  sources: SourceScore[];
  /** What single critics said, also when the score takes its critics from elsewhere. */
  critics: Critics;
  awards: Awards | null;
  ways: WayToPlay[];
  offered: Offered;
  facts: {
    platforms: Named[];
    genres: Named[];
    themes: Named[];
    perspectives: string[];
    series: string[];
    developers: string[];
    publishers: string[];
    otherCompanies: string[];
  };
  releases: Release[];
  websites: { type: string; url: string; type_id: number }[];
  stores: NamedLink[];
  /** Links that only Wikidata knows. */
  wikidataLinks: NamedLink[];
  folded: FoldedGame[];
  versions: (GameCard & { type: string | null })[];
  /** The best known mods of this game. Some games have more than a thousand. */
  mods: { games: GameCard[]; total: number };
  similar: (GameCard & { reason: string })[];
}

export interface Named {
  name: string;
  slug: string | null;
}

export type GameLookup = { found: "page"; erotic: boolean; page: GamePage } | { found: "folded"; main: { id: number; slug: string } } | { found: "merged"; into: { id: number; slug: string } } | null;

/** A game that was merged can lead to one that was merged later, and this ends a circle of them. */
const MOST_MERGERS = 5;

/** What became of a game that IGDB had twice. */
async function readMerged(sql: Database, id: number): Promise<GameLookup> {
  const [into] = await sql<{ id: number; slug: string }[]>`
    with recursive steps as (
      select became_igdb_id as igdb_id, 1 as step from games where id = ${id} and removed_at is not null
      union
      select g.became_igdb_id, step + 1 from steps join games g using (igdb_id) where g.removed_at is not null and step < ${MOST_MERGERS}
    )
    select g.id, g.slug from steps join games g using (igdb_id) where g.removed_at is null order by step limit 1`;
  return into ? { found: "merged", into } : null;
}

export async function getGame(sql: Database, id: number, today = new Date(), traitName: TraitName = ({ label }) => label): Promise<GameLookup> {
  const [folding] = await sql<{ id: number; slug: string }[]>`
    select g.id, g.slug from foldings f join games g on g.id = f.main_game_id where f.game_id = ${id}`;
  if (folding) return { found: "folded", main: folding };
  const [game] = await sql<GameRow[]>`
    select ${cardColumns(sql)}, c.erotic, coalesce(c.release_date > ${today}::date, false) as upcoming, scores.breakdown, g.summary, g.url as "igdbUrl",
      case when g.scene_image_id is not null then jsonb_build_object(
        'imageId', g.scene_image_id, 'kind', g.scene_kind, 'width', g.scene_width, 'height', g.scene_height) end as scene,
      g.perspective_ids,
      g.series_ids, g.franchise_ids, g.genre_ids, g.theme_ids, c.platform_ids,
      array(${entriesOf(sql, sql`g.id`)}) as entries,
      type.name as type,
      -- IGDB dates a release more carefully than it keeps the game's status.
      case
        when first.is_out and g.status_id = any(${UNFINISHED.games}::int[]) then null
        when first.status = any(${UNFINISHED.releases}::text[]) then coalesce(status.name, first.status)
        else status.name
      end as status,
      array(
        select a.name from alternative_names a
        where a.game_id = g.id and a.name <> c.name and ${isProgramFile(sql)} is not true
        union
        select g.name where g.name <> c.name
        order by name)
        as "alternativeNames"
    from catalog c join games g on g.id = c.game_id
    left join game_scores scores on scores.game_id = c.game_id
    left join terms type on type.kind = 'game-type' and type.id = g.type_id
    left join terms status on status.kind = 'game-status' and status.id = g.status_id
    left join lateral (
      ${firstRelease(sql, sql`g.id`, today)}
    ) first on true
    where c.game_id = ${id}`;
  if (!game) return readMerged(sql, id);

  const [sources, critics, awards, ways, offered, companies, releases, websites, stores, wikidata, folded, versions, mods, similar, terms] = await Promise.all([
    readSources(sql, id, game.breakdown),
    readCritics(sql, id),
    readAwards(sql, id, game.entries),
    readWays(sql, id),
    readOffered(sql, game.entries),
    sql<{ name: string; developer: boolean; publisher: boolean }[]>`
      select t.name, developer, publisher from game_companies gc
      join terms t on t.kind = 'company' and t.id = gc.company_id
      where gc.game_id = ${id} order by t.name`,
    sql<Release[]>`
      select r.label, region.name as region, nullif(status.name, 'Full Release') as status,
        array_agg(distinct coalesce(platform.name, 'Unknown platform')) as platforms
      from releases r
      left join terms platform on platform.kind = 'platform' and platform.id = r.platform_id
      left join terms region on region.kind = 'release-region' and region.id = r.region_id
      left join terms status on status.kind = 'release-status' and status.id = r.status_id
      where r.game_id = any(${game.entries}::int[])
      group by r.date, r.label, region.name, nullif(status.name, 'Full Release')
      order by r.date nulls last, region.name nulls first`,
    sql<{ type: string; url: string; type_id: number }[]>`
      select distinct coalesce(t.name, 'Website') as type, w.url, w.type_id from websites w
      left join terms t on t.kind = 'website-type' and t.id = w.type_id
      where w.game_id = any(${game.entries}::int[]) order by w.type_id nulls last, w.url`,
    sql<NamedLink[]>`
      select t.name, e.url from ${linkedIds(sql)} e
      join terms t on t.kind = 'external-source' and t.slug = e.source
      where e.game_id = any(${game.entries}::int[])
      order by t.name, e.external_id`,
    sql<{ kind: string; url: string }[]>`
      select distinct w.kind, w.url from ${sureIds(sql, "wikidata")} e join wikidata_links w on w.item = e.external_id
      where e.game_id = any(${game.entries}::int[])`,
    readFolded(sql, id, today),
    readVersions(sql, id, game.entries),
    readMods(sql, game.entries),
    readSimilar(sql, id, traitName),
    sql<{ kind: string; id: number; name: string; slug: string | null }[]>`
      select kind, id, name, slug from terms
      where (kind = 'platform' and id = any(${game.platform_ids}::int[]))
        or (kind = 'genre' and id = any(${game.genre_ids}::int[]))
        or (kind = 'theme' and id = any(${game.theme_ids}::int[]))
        or (kind = 'perspective' and id = any(${game.perspective_ids}::int[]))
        or (kind = 'series' and id = any(${game.series_ids}::int[]))
        or (kind = 'franchise' and id = any(${game.franchise_ids}::int[]))
      order by name`,
  ]);

  const named = (...kinds: string[]): Named[] =>
    terms.filter((term) => kinds.includes(term.kind)).map(({ name, slug }) => ({ name, slug }));
  const names = (...kinds: string[]) => [...new Set(named(...kinds).map((term) => term.name))];
  const { erotic, entries: _, breakdown: _breakdown, perspective_ids, series_ids, franchise_ids, genre_ids, theme_ids, platform_ids, ...shown } = game;
  const inOwnWords = { type: shown.type && said("type", shown.type), status: shown.status && said("status", shown.status) };
  return {
    found: "page",
    erotic,
    page: {
      game: { ...shown, ...inOwnWords },
      sources,
      critics,
      awards,
      ways,
      offered,
      facts: {
        platforms: named("platform"),
        genres: allSaid("genre", named("genre")),
        themes: allSaid("theme", named("theme")),
        perspectives: allSaid("perspective", named("perspective")).map(({ name }) => name),
        series: names("series", "franchise"),
        developers: companies.filter((company) => company.developer).map((company) => company.name),
        publishers: companies.filter((company) => company.publisher).map((company) => company.name),
        otherCompanies: companies
          .filter((company) => !company.developer && !company.publisher)
          .map((company) => company.name),
      },
      releases: releases.map((release) => ({ ...release, status: release.status && said("release", release.status), region: release.region && said("region", release.region) })),
      websites: websites.map((link) => ({ ...link, type: said("link", link.type) })),
      stores: [...stores],
      wikidataLinks: linksToAdd(wikidata, { websites, stores }),
      folded: [...folded],
      versions: versions.map((version) => ({ ...version, type: version.type && said("type", version.type) })),
      mods,
      similar,
    },
  };
}

type GameRow = GamePage["game"] & {
  erotic: boolean;
  /** This game, and the ports that are the same game. */
  entries: number[];
  breakdown: SourceScore[] | null;
  perspective_ids: number[];
  series_ids: number[];
  franchise_ids: number[];
  genre_ids: number[];
  theme_ids: number[];
  platform_ids: number[];
};

const MODS_SHOWN = 12;

/** The editions and add-ons that have no page of their own. */
function readFolded(sql: Database, id: number, today: Date) {
  return sql<FoldedGame[]>`
    select g.id, g.name, f.kind, t.name as type, first.label as "releaseLabel",
      coalesce(s.state, 'none') as "scoreState", s.combined
    from foldings f join games g on g.id = f.game_id
    left join game_scores s on s.game_id = g.id
    left join terms t on t.kind = 'game-type' and t.id = g.type_id
    left join lateral (
      ${firstRelease(sql, sql`g.id`, today)}
    ) first on true
    where f.main_game_id = ${id} and f.kind <> 'port' and g.removed_at is null
    order by first.date nulls last, g.name`;
}

/** Each source's own numbers beside what the score made of them. */
async function readSources(sql: Database, id: number, breakdown: SourceScore[] | null): Promise<SourceScore[]> {
  let published = breakdown ?? [];
  // Remove this fallback once every catalog has been rebuilt with source figures.
  if (published.some((row) => !row.urls)) {
    const live = await sql<Omit<SourceScore, "counted">[]>`select * from (${currentValues(sql)}) v where game_id = ${id}`;
    published = published.flatMap((part) => {
      const row = live.find((value) => value.source === part.source && value.audience === part.audience);
      return row ? [{ ...row, counted: part.counted }] : [];
    });
  }
  const extras = published.some((row) => row.source === "steam") ? await readExtras(sql, id) : undefined;
  return published
    .sort((a, b) => a.audience.localeCompare(b.audience) || a.source.localeCompare(b.source))
    .map(({ source, audience, measure, rawValue, scaleMax, votes, urls, counted }) => ({
      source, audience, measure, rawValue, scaleMax, votes, urls, counted, ...(source === "steam" ? { extras } : {}),
    }));
}

/** Remakes, remasters, bundles and the like: related, but games of their own. */
function readVersions(sql: Database, id: number, entries: number[]) {
  return sql<(GameCard & { type: string | null })[]>`
    with own as (select igdb_id, parent_igdb_id from games where id = any(${entries}::int[]))
    select ${cardColumns(sql)}, t.name as type
    from (
      select coalesce(f.main_game_id, related.id) as id
      from (
        select g.id from game_links l join games g on g.igdb_id = l.target_igdb_id where l.game_id = any(${entries}::int[])
        union
        select l.game_id from game_links l join own on l.target_igdb_id = own.igdb_id
        union
        select p.id from own join games p on p.igdb_id = own.parent_igdb_id
        union
        select g.id from games g join own on g.parent_igdb_id = own.igdb_id
      ) related
      left join foldings f on f.game_id = related.id and f.kind = 'port'
      group by 1
    ) related
    join catalog c on c.game_id = related.id
    left join terms t on t.kind = 'game-type' and t.id = c.type_id
    where c.game_id <> ${id} and not (c.type_id = ${GAME_TYPE.mod} and exists (
      select from games g join own on g.parent_igdb_id = own.igdb_id where g.id = c.game_id))
    order by c.release_date nulls last, c.name`;
}

async function readMods(sql: Database, entries: number[]): Promise<GamePage["mods"]> {
  const rows = await sql<(GameCard & { total: number })[]>`
    select ${cardColumns(sql)}, count(*) over ()::int as total
    from games g join catalog c on c.game_id = g.id
    where g.parent_igdb_id in (select igdb_id from games where id = any(${entries}::int[])) and g.type_id = ${GAME_TYPE.mod}
    order by c.popularity desc, c.release_date nulls last, c.game_id limit ${MODS_SHOWN}`;
  return { games: rows.map(({ total: _, ...game }) => game), total: rows[0]?.total ?? 0 };
}

/** What a page calls a trait of the list that two games have in common. */
type TraitName = (trait: { address: string; label: string }) => string;

async function readSimilar(sql: Database, id: number, traitName: TraitName): Promise<(GameCard & { reason: string })[]> {
  const [row] = await sql<{ items: SimilarGame[] }[]>`select items from similar_games where game_id = ${id}`;
  const items = await suggestGames(sql, feelSoFar(sql), id, row?.items ?? []);
  if (items.length === 0) return [];
  const ids = items.map((item) => item.id);
  const wanted = items.flatMap((item) =>
    item.reasons.map((reason) => ({ kind: TERM_KIND[reason.kind], id: reason.id })),
  );
  const [cards, terms] = await Promise.all([
    sql<GameCard[]>`select ${cardColumns(sql)} from catalog c where c.game_id = any(${ids}::int[])`,
    sql<{ kind: string; id: number; name: string }[]>`
      select distinct t.kind, t.id, t.name from terms t
      join jsonb_to_recordset(${sql.json(wanted)}) as w(kind text, id int) on w.kind = t.kind and w.id = t.id`,
  ]);
  const names = new Map(terms.map((term) => [`${term.kind}:${term.id}`, term.name]));
  const explain = ({ reasons, inCommon }: SuggestedGame) => describeReasons(reasons, (kind, term) => names.get(`${kind}:${term}`), inCommon.map(traitName));
  return items.flatMap((item) => {
    const card = cards.find((candidate) => candidate.id === item.id);
    return card ? [{ ...card, reason: explain(item) }] : [];
  });
}
