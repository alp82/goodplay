import type { Transaction } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { claimedIds } from "../matching/counts.ts";
import { normalizeName } from "./names.ts";
import { countVotes, popularityOf } from "./popularity.ts";

export interface Folding {
  game: number;
  main: number;
  kind: "edition" | "addon" | "port";
}

/** Two names are one when they are read the same. "Diablo+" is not "Diablo". */
const title = (name: string) => normalizeName(name.replaceAll("+", " plus "));

export interface Port {
  game: number;
  name: string;
  known: number;
  of: number;
  nameOf: string;
  knownOf: number;
  /** The game it comes from already belongs to another one, as an edition or an add-on. */
  folded: boolean;
}

/**
 * IGDB gives many ports an entry of their own. One with the name of its game is
 * that game: nobody looks for a second "Need for Speed: Most Wanted". The best
 * known entry stands for all, because the obscure one is as often the original.
 */
export function chooseEntries(ports: Port[]): Folding[] {
  const same = ports.filter(({ name, nameOf }) => title(name) !== "" && title(name) === title(nameOf));
  const known = new Map(same.flatMap((port) => [[port.game, port.known], [port.of, port.knownOf]] as const));
  const folded = same.filter((port) => port.folded);
  const placed = new Set(folded.map(({ game }) => game));
  const above = new Map(same.filter((port) => !port.folded).map((port) => [port.game, port.of]));
  const families = Map.groupBy([...above].flat(), (game) => {
    let first = game;
    for (let steps = 0, next = above.get(game); next !== undefined && steps < 10; steps++, next = above.get(next)) first = next;
    return first;
  });
  return [
    ...folded.map(({ game, of }): Folding => ({ game, main: of, kind: "port" })),
    ...[...families].flatMap(([first, games]) => {
      // The original wins a tie.
      const main = placed.has(first) ? first : games.reduce((best, game) => ((known.get(game) ?? 0) > (known.get(best) ?? 0) ? game : best), first);
      return [...new Set([first, ...games])].filter((game) => game !== main).map((game): Folding => ({ game, main, kind: "port" }));
    }),
  ];
}

/** Follow the same ancestry for bundle contents and for the final list. */
export const familyRoots = (tx: Transaction) => tx`
    with recursive climb as (
      select game_id, parent_id, kind, 1 as depth from parents
      union all
      -- An add-on anywhere above makes this an add-on too.
      select c.game_id, p.parent_id, case when p.kind = 'addon' or c.kind = 'port' then p.kind else c.kind end, c.depth + 1
      from climb c join parents p on p.game_id = c.parent_id
      where c.depth < 10
    )
    select c.game_id, c.parent_id as main_game_id, c.kind
    from climb c
    where not exists (select from parents p where p.game_id = c.parent_id)`;

/**
 * Notes for each bundle whether all that is in it is one game or belongs to it:
 * an edition with its add-ons, a season pass, a pack of costumes. `whole` says
 * that the game itself is in it.
 */
export async function readOwnBundles(tx: Transaction): Promise<void> {
  await tx`
    create temp table own_bundles on commit drop as
    select b.id as game_id, min(root.id) as main_id, bool_or(p.game_id is null or p.kind = 'edition') as whole
    from games b
    join game_links l on l.kind = 'bundle' and l.target_igdb_id = b.igdb_id
    join games held on held.id = l.game_id and held.removed_at is null
    left join (${familyRoots(tx)}) p on p.game_id = held.id
    cross join lateral (select coalesce(p.main_game_id, held.id) as id) root
    where b.type_id = ${GAME_TYPE.bundle} and b.removed_at is null and not exists (select from parents own where own.game_id = b.id)
    group by b.id having count(distinct root.id) = 1 and min(root.id) <> b.id`;
  await tx`analyze own_bundles`;
}

export async function joinPorts(tx: Transaction): Promise<Folding[]> {
  const ports = await tx<Port[]>`
    with votes as materialized (
      select game_id, source, vote_count from observations where ended_at is null
    ), known as materialized (
      select g.id, ${popularityOf(tx)} as popularity from games g left join (${countVotes(tx, tx`votes`)}) v on v.game_id = g.id
    )
    select g.id as game, g.name, k.popularity as known, o.id as of, o.name as "nameOf", ko.popularity as "knownOf",
      exists(select from parents p where p.game_id = o.id) as folded
    from games g left join own_bundles b on b.game_id = g.id and b.whole
    left join games named on named.igdb_id = g.parent_igdb_id
    join games o on o.id = coalesce(b.main_id, named.id)
    join known k on k.id = g.id
    join known ko on ko.id = o.id
    where (g.type_id = any(${[GAME_TYPE.port, GAME_TYPE.expandedGame]}::int[]) or b.game_id is not null) and o.type_id is distinct from ${GAME_TYPE.mod}
      and g.removed_at is null and o.removed_at is null and o.id <> g.id
      and not exists (select from parents p where p.game_id = g.id)
    order by g.id`;
  return chooseEntries(ports);
}

/** "Payday 2: Legacy Collection" and "Fallout 4: Season Pass", where everything in the bundle is of the game in its name. */
export async function foldOwnBundles(tx: Transaction): Promise<Folding[]> {
  const bundles = await tx<(Folding & { name: string; nameOf: string })[]>`
    select b.game_id as game, b.main_id as main, case when b.whole then 'edition' else 'addon' end as kind, g.name, m.name as "nameOf"
    from own_bundles b join games g on g.id = b.game_id join games m on m.id = b.main_id
    where not exists (select from parents p where p.game_id = b.game_id)
    order by b.game_id`;
  return bundles.filter(({ name, nameOf }) => title(name).startsWith(`${title(nameOf)} `)).map(({ game, main, kind }) => ({ game, main, kind }));
}

/** How the name of a better version ends. */
const BETTER = /(?: (?:edition|version|cut|deluxe|dx|hd|redux|revised|extended|enhanced|reloaded|plus))$/;

/**
 * "The Witcher 2: Enhanced Edition" took the place of The Witcher 2 in the
 * store. IGDB calls it a game of its own, but links both to one page of Steam,
 * so whoever reviewed the one reviewed the other.
 */
export async function foldBySteamPage(tx: Transaction): Promise<Folding[]> {
  const pairs = await tx<{ game: number; main: number; name: string; nameOf: string }[]>`
    with pages as materialized (
      select game_id, substring(url from 'store[.]steampowered[.]com/app/([0-9]+)') as app from websites
      where url like '%store.steampowered.com/app/%'
      union
      select game_id, external_id from ${claimedIds(tx, "steam")} e where decision <> 'rejected'
      except
      select game_id, external_id from ${claimedIds(tx, "steam")} e where decision = 'rejected'
    )
    select distinct g.id as game, o.id as main, g.name, o.name as "nameOf"
    from games g join games o on o.igdb_id = g.parent_igdb_id
    join pages own on own.game_id = g.id
    join pages other on other.game_id = o.id and other.app = own.app
    where g.type_id = any(${[GAME_TYPE.port, GAME_TYPE.expandedGame]}::int[]) and g.removed_at is null and o.removed_at is null and o.id <> g.id
      and not exists (select from parents p where p.game_id = g.id)
    order by game`;
  return pairs
    .filter(({ name, nameOf }) => title(name).startsWith(`${title(nameOf)} `) && BETTER.test(title(name)))
    .map(({ game, main }) => ({ game, main, kind: "edition" }));
}

/** What stands behind a game's name when the same game is sold again. */
const PACKAGE = "deluxe|game of the year|goty|ultimate|complete|definitive|gold|platinum|collectors|limited|special|premium|standard|enhanced|extended|legendary|digital|digital deluxe|launch|day one";
/** What only makes sense beside its game. */
const BESIDE = "season pass|starter pack|founders pack|soundtrack|original soundtrack|demo|playtest|open beta|closed beta";
const EDITION_NAME = new RegExp(`^(.+?) (?:the )?(?:${PACKAGE}) (?:edition|version|bundle)$`);
const ADDON_NAME = new RegExp(`^(.+?) (?:the )?(?:${BESIDE})$`);

/** The name of the main game that a name speaks of, when it is one of an edition or an add-on. */
export function mainNameIn(name: string): { main: string; kind: "edition" | "addon" } | null {
  const normalized = normalizeName(name);
  const [edition, addon] = [EDITION_NAME.exec(normalized), ADDON_NAME.exec(normalized)];
  if (edition) return { main: edition[1]!, kind: "edition" };
  return addon ? { main: addon[1]!, kind: "addon" } : null;
}

/**
 * Editions and add-ons that IGDB files as games of their own, without a word
 * about the game they belong to. Their names say it. The other game has to be
 * the only one of its name and made by the same company, and a collection of
 * several games is none of these.
 */
export async function foldByName(tx: Transaction): Promise<Folding[]> {
  const listed = await tx<{ id: number; name: string }[]>`
    select g.id, g.name from games g
    where g.removed_at is null and g.type_id is distinct from ${GAME_TYPE.mod} and not exists (select from parents p where p.game_id = g.id)`;
  const named = listed.flatMap(({ id, name }) => {
    const found = mainNameIn(name);
    return found ? [{ id, ...found }] : [];
  });
  const wanted = new Set(named.map(({ main }) => main));
  const mains = Map.groupBy(listed.map(({ id, name }) => ({ id, name: normalizeName(name) })).filter(({ name }) => wanted.has(name)), ({ name }) => name);
  const pairs = named.flatMap(({ id, main, kind }) => {
    const found = mains.get(main) ?? [];
    return found.length === 1 && found[0]!.id !== id ? [{ game: id, main: found[0]!.id, kind }] : [];
  });
  const sure = await tx<Folding[]>`
    select p.game, p.main, p.kind
    from jsonb_to_recordset(${tx.json(pairs)}) as p(game int, main int, kind text)
    join games g on g.id = p.game
    where g.type_id in (${GAME_TYPE.main}, ${GAME_TYPE.bundle})
      and exists (
        select from game_companies a join game_companies b using (company_id) where a.game_id = p.game and b.game_id = p.main)
      and (select count(*) from game_links l where l.kind = 'bundle' and l.target_igdb_id = g.igdb_id) <= 1
    order by p.game`;
  return [...sure];
}
