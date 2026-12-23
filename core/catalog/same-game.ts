import type { Transaction } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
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
    for (let steps = 0; above.has(first) && steps < 10; steps++) first = above.get(first)!;
    return first;
  });
  return [
    ...folded.map(({ game, of }): Folding => ({ game, main: of, kind: "port" })),
    ...[...families].flatMap(([first, games]) => {
      // The original wins a tie.
      const main = placed.has(first) ? first : games.reduce((best, game) => (known.get(game)! > known.get(best)! ? game : best), first);
      return [...new Set([first, ...games])].filter((game) => game !== main).map((game): Folding => ({ game, main, kind: "port" }));
    }),
  ];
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
    from games g join games o on o.igdb_id = g.parent_igdb_id
    join known k on k.id = g.id
    join known ko on ko.id = o.id
    where g.type_id = any(${[GAME_TYPE.port, GAME_TYPE.expandedGame]}::int[]) and o.type_id is distinct from ${GAME_TYPE.mod}
      and g.removed_at is null and o.removed_at is null and o.id <> g.id
      and not exists (select from parents p where p.game_id = g.id)
    order by g.id`;
  return chooseEntries(ports);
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
