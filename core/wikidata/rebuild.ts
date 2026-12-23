import { normalizeName } from "../catalog/names.ts";
import type { Fragment, Transaction } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import type { Decision } from "../matching/steam.ts";
import { SOURCES } from "../sources.ts";
import { type ItemClaim, settleItemClaims } from "./match.ts";

const REASON_SAME_NAME = "Only the name and the year are the same";
const GONE = "The game is gone from IGDB";
/** Re-releases of a game that has an entry of its own. */
const VERSIONS = [GAME_TYPE.bundle, GAME_TYPE.remake, GAME_TYPE.remaster, GAME_TYPE.expandedGame, GAME_TYPE.port];

interface ClaimRow {
  item: string;
  gameId: number;
  mainGameId: number;
  isGame: boolean;
  byIgdb: boolean;
  bySteam: boolean;
  isOriginal: boolean;
  byVersion: boolean;
  decidedByPerson: Decision | null;
  label: string | null;
  itemYear: number | null;
  name: string;
  yearsApart: number | null;
  /** The game at IGDB that this one is a version of, or itself. */
  family: number;
}

type DatedGame = Pick<ClaimRow, "gameId" | "mainGameId" | "name" | "isOriginal" | "family"> & { year: number };
/** Our games by name and year. */
type DatedGames = Map<string, DatedGame[]>;

interface Match {
  game_id: number;
  item: string;
  decision: Decision;
  reason: string;
}

/**
 * Decides again which of our games each Wikidata item is, from the ids that
 * both know. Items without one are only proposed, by name and year. What a
 * person decided stays.
 */
export async function rebuildWikidataMatches(tx: Transaction, at: Date): Promise<void> {
  await keepPersonsDecisions(tx, at);
  // Right after an import Postgres still plans for small tables, and needs minutes instead of seconds.
  await tx`analyze wikidata_items, wikidata_names, wikidata_links`;
  const found = await tx<ClaimRow[]>`
    with ids as (
      ${sharedIds(tx)}
      union all
      select e.external_id, e.game_id, false, false from external_ids e
      where e.source = 'wikidata' and e.decided_by = 'person'
    ), claims as (
      select item, game_id, bool_or(by_igdb) as by_igdb, bool_or(by_steam) as by_steam from ids group by item, game_id
    )
    select c.item, c.game_id as "gameId", coalesce(f.main_game_id, c.game_id) as "mainGameId", i.kind = 'game' as "isGame",
      c.by_igdb as "byIgdb", c.by_steam as "bySteam", false as "byVersion", ${isOriginal(tx)} as "isOriginal",
      case when e.decided_by = 'person' then e.decision end as "decidedByPerson", i.label, i.release_year as "itemYear", g.name,
      abs(i.release_year - extract(year from g.first_release_date)::int) as "yearsApart", ${family(tx)} as family
    from claims c
    join wikidata_items i using (item)
    join games g on g.id = c.game_id and g.removed_at is null
    left join foldings f on f.game_id = c.game_id
    left join external_ids e on e.game_id = c.game_id and e.source = 'wikidata' and e.external_id = c.item`;
  const dated = await readDatedGames(tx);
  const rows = [...Map.groupBy(found, (row) => row.item).values()].flatMap((own) => toOriginal(own, dated));
  const different = await withoutCommonName(tx, rows.filter((row) => (row.yearsApart ?? 0) > 1 && !sameName(row)));
  const claims = rows.map((row): ItemClaim => ({
    ...row, sameName: sameName(row), looksDifferent: different.has(row), hasNamesake: hasNamesake(row, dated),
  }));
  const matches: Match[] = [...settleItemClaims(claims)].map(([claim, judgement]) => ({
    game_id: claim.gameId, item: claim.item, ...judgement,
  }));
  const settledGames = new Set([
    ...matches.filter((match) => match.decision === "verified").map((match) => match.game_id),
    ...claims.filter((claim) => claim.decidedByPerson === "verified").map((claim) => claim.gameId),
  ]);
  matches.push(...(await proposals(tx, settledGames, dated)));
  await storeMatches(tx, matches, at);
}

const isOriginal = (tx: Transaction): Fragment => tx`g.type_id <> all(${VERSIONS}::int[])`;
const family = (tx: Transaction): Fragment => tx`coalesce(g.parent_igdb_id, g.igdb_id)`;
const keyOf = (name: string, year: number) => `${year} ${normalizeName(name)}`;
const sameName = (row: ClaimRow) => row.label !== null && normalizeName(row.label) === normalizeName(row.name);

async function readDatedGames(tx: Transaction): Promise<DatedGames> {
  const games = await tx<DatedGame[]>`
    select g.id as "gameId", coalesce(f.main_game_id, g.id) as "mainGameId", g.name, ${isOriginal(tx)} as "isOriginal", ${family(tx)} as family,
      extract(year from g.first_release_date)::int as year
    from games g left join foldings f on f.game_id = g.id
    where g.removed_at is null and g.first_release_date is not null`;
  return Map.groupBy(games, (game) => keyOf(game.name, game.year));
}

/** The original games with exactly the name and year of a claim's item. */
const describedBy = (row: ClaimRow, dated: DatedGames): DatedGame[] =>
  row.label === null || row.itemYear === null ? [] : (dated.get(keyOf(row.label, row.itemYear)) ?? []).filter((game) => game.isOriginal);

/**
 * People give an item the ids of what is on sale today, which is often a later
 * version: that of Empire Earth II has those of its Gold Edition. When all of an
 * item's ids are of versions, it is the one original with its name and year.
 */
function toOriginal(claims: ClaimRow[], dated: DatedGames): ClaimRow[] {
  const [claim] = claims;
  if (!claim || claims.some((row) => row.isOriginal || row.decidedByPerson || (sameName(row) && row.yearsApart === 0))) return claims;
  const described = describedBy(claim, dated);
  const related = described.filter((game) => claims.some((row) => row.family === game.family));
  const [original, ...others] = related.length > 0 ? related : described;
  if (!original || others.length > 0) return claims;
  const { year: _, ...game } = original;
  return [{ ...claim, ...game, byIgdb: false, bySteam: false, byVersion: true, yearsApart: 0 }];
}

function hasNamesake(row: ClaimRow, dated: DatedGames): boolean {
  if (sameName(row) && row.yearsApart !== null && row.yearsApart <= 1) return false;
  const described = describedBy(row, dated);
  return described.length > 0 && described.every((game) => game.gameId !== row.gameId && game.family !== row.family);
}

/**
 * Every id that an item and a game share. Each kind of id is a join of its own,
 * because one join with "or" compares every item with every game, for minutes.
 */
const sharedIds = (tx: Transaction): Fragment => tx`
  select i.item, g.id as game_id, true as by_igdb, false as by_steam
  from wikidata_items i, unnest(i.igdb_ids) number join games g on g.igdb_id = number where i.removed_at is null
  union all
  select i.item, g.id, true, false
  from wikidata_items i, unnest(i.igdb_slugs) word join games g on g.slug = word where i.removed_at is null
  union all
  select i.item, e.game_id, false, true
  from wikidata_items i, unnest(i.steam_ids) app
  join external_ids e on e.source = 'steam' and e.external_id = app and e.decision = 'verified'
  where i.removed_at is null`;

/** Of these, the ones where not even the item's names in other languages are among the game's. */
async function withoutCommonName(tx: Transaction, rows: ClaimRow[]): Promise<Set<ClaimRow>> {
  if (rows.length === 0) return new Set();
  // "Pac Man" and "Pacman" are one name here.
  const key = (name: string) => normalizeName(name).replaceAll(" ", "");
  const ofItems = await tx<{ item: string; name: string }[]>`
    select item, name from wikidata_names where item = any(${rows.map((row) => row.item)})`;
  const ofGames = await tx<{ gameId: number; name: string }[]>`
    select game_id as "gameId", name from alternative_names where game_id = any(${rows.map((row) => row.gameId)})`;
  const itemNames = Map.groupBy(ofItems, ({ item }) => item);
  const gameNames = Map.groupBy(ofGames, ({ gameId }) => gameId);
  return new Set(
    rows.filter((row) => {
      const ours = new Set([row, ...(gameNames.get(row.gameId) ?? [])].map(({ name }) => key(name)));
      return !(itemNames.get(row.item) ?? []).some(({ name }) => ours.has(key(name)));
    }),
  );
}

/** Games with the name and year of an item that shares no id with any of ours. */
async function proposals(tx: Transaction, settledGames: ReadonlySet<number>, dated: DatedGames): Promise<Match[]> {
  const items = await tx<{ item: string; label: string; year: number }[]>`
    with ids as (${sharedIds(tx)})
    select i.item, i.label, i.release_year as year from wikidata_items i
    where i.removed_at is null and i.kind = 'game' and i.label is not null and i.release_year is not null
      and not exists (select from ids where ids.item = i.item)
      and not exists (
        select from external_ids e where e.source = 'wikidata' and e.external_id = i.item and e.decided_by = 'person'
          and e.decision = 'verified')`;
  return items.flatMap(({ item, label, year }) =>
    (dated.get(keyOf(label, year)) ?? [])
      .filter((game) => !settledGames.has(game.gameId))
      .map((game) => ({ game_id: game.gameId, item, decision: "candidate" as const, reason: REASON_SAME_NAME })),
  );
}

/** A game that is gone must not keep an item. The decision holds again when the game returns. */
async function keepPersonsDecisions(tx: Transaction, at: Date): Promise<void> {
  await tx`
    update external_ids e set
      decision = case when g.removed_at is null then 'verified' else 'candidate' end,
      reason = case when g.removed_at is null then 'The game is back on IGDB' else ${GONE} end,
      decided_at = ${at}
    from games g
    where g.id = e.game_id and e.source = 'wikidata' and e.decided_by = 'person'
      and e.decision = case when g.removed_at is null then 'candidate' else 'verified' end`;
}

async function storeMatches(tx: Transaction, matches: Match[], at: Date): Promise<void> {
  await tx`
    create temp table new_matches (game_id int, item text, decision text, reason text, primary key (game_id, item)) on commit drop`;
  for (let start = 0; start < matches.length; start += 20_000) {
    await tx`
      insert into new_matches
      select * from jsonb_to_recordset(${tx.json(matches.slice(start, start + 20_000) as never)})
        as r(game_id int, item text, decision text, reason text)`;
  }
  await tx`analyze new_matches`;
  // First everything that stops being verified: an item can be verified for one game at a time.
  await tx`
    delete from external_ids e
    where e.source = 'wikidata' and e.decided_by = 'rule' and not exists (
      select from new_matches m
      where m.game_id = e.game_id and m.item = e.external_id and (m.decision = 'verified' or e.decision <> 'verified'))`;
  await tx`
    insert into external_ids (game_id, source, external_id, url, decision, decided_by, reason, decided_at)
    select game_id, 'wikidata', item, ${SOURCES.wikidata.matches.page("")} || item, decision, 'rule', reason, ${at}
    from new_matches
    on conflict (game_id, source, external_id) do update set
      decision = excluded.decision, reason = excluded.reason, decided_at = excluded.decided_at
    where external_ids.decided_by = 'rule'
      and (external_ids.decision, external_ids.reason) is distinct from (excluded.decision, excluded.reason)`;
  // The search names are collected next, through these rows.
  await tx`analyze external_ids`;
}

/** Records a person's decision about an item and a game. The rules keep to it from then on. */
export async function decideWikidataMatch(
  tx: Transaction,
  options: { item: string; gameId: number; decision: "verified" | "rejected"; reason: string; at: Date },
): Promise<void> {
  const { item, gameId, decision, reason, at } = options;
  if (decision === "verified") {
    await tx`
      update external_ids set decision = 'rejected', reason = 'A person gave this item to another game',
        decided_by = 'rule', decided_at = ${at}
      where source = 'wikidata' and external_id = ${item} and game_id <> ${gameId} and decision = 'verified'`;
  }
  await tx`
    insert into external_ids (game_id, source, external_id, url, decision, decided_by, reason, decided_at)
    values (${gameId}, 'wikidata', ${item}, ${SOURCES.wikidata.matches.page(item)}, ${decision}, 'person', ${reason}, ${at})
    on conflict (game_id, source, external_id) do update set
      decision = excluded.decision, decided_by = excluded.decided_by,
      reason = excluded.reason, decided_at = excluded.decided_at`;
}
