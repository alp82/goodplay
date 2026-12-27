import type { Fragment, Queryable, Transaction } from "../db/client.ts";
import type { Multiplayer } from "../igdb/shapes.ts";
import { GAME_MODE, GENRE, PLATFORM_TYPE, WII_U } from "../igdb/terms.ts";
import { type Play, PLAY_MENU } from "./query.ts";

/** Alone, as one team, as opponents, with others when nobody says which of the two, or with a crowd in one online world. */
export const WAYS = ["alone", "together", "against", "others", "crowd"] as const;
/** On one screen, side by side with a screen each, online, or nobody says. */
export const PLACES = ["screen", "room", "online", "unknown"] as const;

export interface WayToPlay {
  way: (typeof WAYS)[number];
  place: (typeof PLACES)[number];
  /** The most that can play this way, or null when nobody says. */
  players: number | null;
}

/** What IGDB says about a game and its ports. */
export interface Playable {
  modes: number[];
  multiplayer: Multiplayer[];
  genres: number[];
  platforms: number[];
}

/** More than these don't play on one screen, even where the game can split it. The others are on a network. */
const MOST_ON_ONE_SCREEN = 8;
/** A higher number is nearly always the one for online play in the wrong field, or nonsense: 4,096. */
const MOST_IN_ONE_ROOM = 16;

/**
 * IGDB says outright who can play as a team. Of all others it only has a
 * number, so whether they are opponents follows from the genre. Of 47 well-known
 * games read this way on 23 December 2026 one was wrong. In platformers and old
 * arcade games two players often take turns, so for those a page says less.
 */
const CONTESTS: number[] = [
  GENRE.shooter, GENRE.puzzle, GENRE.racing, GENRE.realTimeStrategy, GENRE.sport, GENRE.strategy,
  GENRE.turnBasedStrategy, GENRE.tactical, GENRE.quiz, GENRE.cardsAndBoards, GENRE.moba,
];
/** Here people are opponents even in a game that also has teams. In a shooter the others may all be on one side. */
const ALWAYS_CONTESTS: number[] = [GENRE.racing, GENRE.realTimeStrategy, GENRE.sport];

type TypeOf = (platform: number) => number | undefined;

export function waysToPlay(game: Playable, typeOf: TypeOf): WayToPlay[] {
  const among = (genres: number[]) => game.genres.some((genre) => genres.includes(genre));
  const isContest = game.genres.includes(GENRE.fighting) || (among(CONTESTS) && !game.genres.includes(GENRE.platform));
  const genre: Rivalry = !isContest ? "unsure" : among(ALWAYS_CONTESTS) ? "always" : "likely";
  const ways = addModes(readNumbers(game, typeOf, genre), game.modes, genre);
  // "With others" is the weaker word for what another sign says about the same place.
  const isSaid = (weak: WayToPlay) => ways.some(({ way, place }) => way !== "others" && way !== "alone" && place === weak.place);
  return ways.filter((way) => way.way !== "others" || !isSaid(way));
}

/** How far a genre says that people who don't play as a team are opponents. */
type Rivalry = "always" | "likely" | "unsure";

/** What the numbers say, which IGDB has for one in four well-known games. */
function readNumbers(game: Playable, typeOf: TypeOf, rivalry: Rivalry): WayToPlay[] {
  const said = joinPlatforms(game.multiplayer);
  const opponents = rivalry === "unsure" ? "others" : "against";
  const read = (isTeam: boolean, inTeam: number | null, all: number | null, placeOf: (players: number | null) => WayToPlay["place"]): WayToPlay[] => {
    const as = (way: WayToPlay["way"], players: number | null): WayToPlay => {
      const place = placeOf(players);
      return { way, place, players: place !== "online" && players !== null && players > MOST_IN_ONE_ROOM ? null : players };
    };
    if (!isTeam && inTeam === null) return all === null ? [] : [as(opponents, all)];
    const hasOpponents = all !== null && (rivalry === "always" ? all >= (inTeam ?? 0) : inTeam !== null && all > inTeam);
    // A team without a number has everybody's, unless that is the number of opponents.
    return [as("together", inTeam ?? (hasOpponents ? null : all)), ...(hasOpponents ? [as(opponents, all)] : [])];
  };
  const offline = read(Boolean(said.offlinecoop), several(said.offlinecoopmax), several(said.offlinemax), (players) => placeOffline(game, said, players, typeOf));
  const online = read(Boolean(said.onlinecoop), several(said.onlinecoopmax), several(said.onlinemax), () => "online");
  const network: WayToPlay[] = said.lancoop && !offline.some(({ way }) => way === "together") ? [{ way: "together", place: "room", players: null }] : [];
  return [...offline, ...network, ...online];
}

/** What the modes add, which nearly every game has. They say nothing about how many. */
function addModes(known: WayToPlay[], modes: number[], rivalry: Rivalry): WayToPlay[] {
  const ways = [...known];
  const is = (mode: number) => modes.includes(mode);
  const knows = (what: Partial<WayToPlay>) => ways.some(({ way, place }) => (what.way ?? way) === way && (what.place ?? place) === place);
  const add = (way: WayToPlay["way"], place: WayToPlay["place"], players: number | null = null) => {
    if (!knows({ way, place })) ways.push({ way, place, players });
  };
  const online = ways.find(({ way, place }) => way !== "together" && place === "online")?.players ?? null;
  const areOpponents = rivalry === "always" || (rivalry === "likely" && (!is(GAME_MODE.coop) || knows({ way: "against" })));
  const opponents = areOpponents ? "against" : "others";

  // Of 131 well-known games with a team and a split screen, 109 have the team on that screen.
  if (is(GAME_MODE.coop) && !knows({ way: "together" })) add("together", is(GAME_MODE.splitScreen) ? "screen" : "unknown");
  if (is(GAME_MODE.splitScreen) && !knows({ place: "screen" })) add(opponents, "screen");
  if (is(GAME_MODE.battleRoyale)) add("against", "online", online);
  if (is(GAME_MODE.mmo)) add("crowd", "online", online);
  if (is(GAME_MODE.multiplayer) && (rivalry === "always" ? !knows({ way: "against" }) : ways.length === 0)) add(opponents, "unknown");
  return is(GAME_MODE.alone) ? [{ way: "alone", place: "unknown", players: null }, ...ways] : ways;
}

/** IGDB writes 1 where it means "no". */
const several = (players: number | undefined): number | null => (players !== undefined && players > 1 ? players : null);

/** The best that any platform offers. Of 208 well-known games with several, 15 differ in whether people can sit side by side. */
function joinPlatforms(rows: Multiplayer[]): Omit<Multiplayer, "platform"> & { platforms: number[] } {
  const any = (field: "splitscreen" | "lancoop" | "offlinecoop" | "onlinecoop") => rows.some((row) => row[field]);
  const most = (field: "offlinecoopmax" | "offlinemax" | "onlinecoopmax" | "onlinemax") => Math.max(0, ...rows.map((row) => row[field] ?? 0));
  const side = rows.filter((row) => row.offlinecoop || several(row.offlinecoopmax) || several(row.offlinemax));
  const platforms = side.flatMap((row) => row.platform ?? []);
  return {
    platforms: platforms.length === side.length ? platforms : [],
    splitscreen: any("splitscreen"), lancoop: any("lancoop"), offlinecoop: any("offlinecoop"), onlinecoop: any("onlinecoop"),
    offlinecoopmax: most("offlinecoopmax"), offlinemax: most("offlinemax"), onlinecoopmax: most("onlinecoopmax"), onlinemax: most("onlinemax"),
  };
}

/** Handhelds and computers on a network have a screen for everybody. */
function placeOffline(game: Playable, said: ReturnType<typeof joinPlatforms>, players: number | null, typeOf: TypeOf): "screen" | "room" {
  if (players !== null && players > MOST_ON_ONE_SCREEN) return "room";
  if (said.splitscreen || game.modes.includes(GAME_MODE.splitScreen)) return "screen";
  // The Wii U also sells games of the handhelds before it, and they stay as they were.
  const others = game.platforms.filter((platform) => platform !== WII_U);
  const types = (said.platforms.length > 0 ? said.platforms : others.length > 0 ? others : game.platforms).map(typeOf);
  if (types.length > 0 && types.every((type) => type === PLATFORM_TYPE.portable)) return "room";
  return said.lancoop && !types.some((type) => type === PLATFORM_TYPE.console || type === PLATFORM_TYPE.arcade) ? "room" : "screen";
}

const BATCH = 20_000;

/** Reads for every listed game how it can be played, and writes only what differs. */
export async function rebuildWays(tx: Transaction): Promise<void> {
  const platforms = new Map((await tx<{ id: number; type: number | null }[]>`
    select id, (details->>'platform_type')::int as type from terms where kind = 'platform'`).map(({ id, type }) => [id, type ?? undefined]));
  const ports = Map.groupBy(await tx<{ id: number; modes: number[]; multiplayer: Multiplayer[]; platforms: number[] }[]>`
    select f.main_game_id as id, g.mode_ids as modes, g.multiplayer, g.platform_ids as platforms from foldings f join games g on g.id = f.game_id
    where f.kind = 'port' and g.removed_at is null and (g.mode_ids <> '{}' or g.multiplayer <> '[]')`, ({ id }) => id);
  await tx`create temp table new_ways (like ways_to_play) on commit drop`;
  await tx`create temp table new_plays (game_id int primary key, plays text[] not null) on commit drop`;
  let after = 0;
  for (;;) {
    const games = await tx<(Playable & { id: number; own: number[] })[]>`
      select c.game_id as id, g.mode_ids as modes, g.multiplayer, c.genre_ids as genres, c.platform_ids as platforms, g.platform_ids as own
      from catalog c join games g on g.id = c.game_id
      where c.game_id > ${after} order by c.game_id limit ${BATCH}`;
    if (games.length === 0) break;
    after = games.at(-1)!.id;
    const known = games.map(({ id, own, ...game }) => {
      const forms = [{ ...game, platforms: own }, ...(ports.get(id) ?? [])];
      const all = { ...game, modes: forms.flatMap(({ modes }) => modes), multiplayer: forms.flatMap(({ multiplayer }) => multiplayer) };
      return { id, ...playFilters(all, forms, (platform) => platforms.get(platform)) };
    });
    const rows = known.flatMap(({ id, ways }) => ways.map((way) => ({ game_id: id, ...way })));
    const filters = known.map(({ id, plays }) => ({ game_id: id, plays }));
    await tx`insert into new_ways select * from jsonb_to_recordset(${tx.json(rows)}) as r(game_id int, way text, place text, players int)`;
    await tx`insert into new_plays select * from jsonb_to_recordset(${tx.json(filters)}) as r(game_id int, plays text[])`;
  }
  await tx`create unique index on new_ways (game_id, way, place)`;
  await tx`analyze new_ways`;
  await tx`
    delete from ways_to_play w
    where not exists (select from new_ways n where n.game_id = w.game_id and n.way = w.way and n.place = w.place)`;
  await tx`
    insert into ways_to_play select * from new_ways
    on conflict (game_id, way, place) do update set players = excluded.players
    where ways_to_play.players is distinct from excluded.players`;
  await tx`analyze new_plays`;
  await tx`update catalog c set plays = n.plays from new_plays n where n.game_id = c.game_id and n.plays <> c.plays`;
}

/** Alone first, and on one screen before online. */
export async function readWays(sql: Queryable, gameId: number): Promise<WayToPlay[]> {
  return [...(await sql<WayToPlay[]>`
    select way, place, players from ways_to_play where game_id = ${gameId}
    order by array_position(${[...WAYS]}::text[], way), array_position(${[...PLACES]}::text[], place)`)];
}

const ASKED = {
  "two-on-one-screen": { place: "screen", least: 2 },
  "four-on-one-screen": { place: "screen", least: 4 },
  "two-online": { place: "online", least: 2 },
  "four-online": { place: "online", least: 4 },
} as const;

/** The same as one team. */
const TEAMS = {
  "team-of-two-on-one-screen": ASKED["two-on-one-screen"],
  "team-of-four-on-one-screen": ASKED["four-on-one-screen"],
  "team-of-two-online": ASKED["two-online"],
  "team-of-four-online": ASKED["four-online"],
} as const;

const LARGER = [5, 6, 7, 8] as const;

const PERHAPS = "perhaps-";

/**
 * Which wishes for company a game fulfils, and which it may: others can join,
 * and nobody says where, or how many. A page never shows both as one list.
 */
export function playsOf(ways: WayToPlay[]): string[] {
  const plays: string[] = ways.length === 0 ? [`${PERHAPS}alone`] : [];
  if (ways.some(({ way }) => way === "alone")) plays.push("alone");
  if (ways.some(({ way }) => way === "crowd")) plays.push("many-online");
  const withOthers = ways.filter(({ way }) => way !== "alone");
  // Rust is online, and nobody says where its teams play. That doesn't make it a game that may be for one screen.
  const isPlaced = withOthers.some(({ place }) => place !== "unknown");
  for (const [play, { place, least }] of Object.entries(ASKED)) {
    // Without a number it is at least two, or it would be a game for one. Many others are enough for everybody.
    const isSaid = withOthers.some((said) => said.place === place && (said.way === "crowd" || (said.players ?? 2) >= least));
    const isOpen = withOthers.some((said) => said.players === null && (said.place === place || !isPlaced));
    if (isSaid) plays.push(play);
    else if (isOpen) plays.push(PERHAPS + play);
  }
  return plays;
}

/** The menu stops at four. Sentences can name larger parties. */
function forGroups(ways: WayToPlay[]): string[] {
  const plays = playsOf(ways);
  for (const [place, where] of [["online", "online"], ["screen", "on-one-screen"]] as const) {
    const here = ways.filter((way) => way.place === place);
    for (const count of LARGER) {
      if (here.some((way) => way.way === "crowd" || (way.players ?? 0) >= count)) plays.push(`${count}-${where}`);
      else if (here.some((way) => way.players === null) || plays.includes(`perhaps-four-${where}`)) plays.push(`perhaps-${count}-${where}`);
    }
  }
  return plays;
}

/**
 * A page of a game may read a team out of its modes. Whoever asks for one gets
 * only games of which IGDB says that a team plays right there, and for four that
 * it has so many. Of "co-operative" beside "split screen" one in six is wrong,
 * so those are perhaps for a team. The genre has no say.
 */
function forTeams(game: Playable, typeOf: TypeOf, ways: WayToPlay[], plays: string[]): string[] {
  const said = joinPlatforms(game.multiplayer);
  const [offline, online] = [several(said.offlinecoopmax), several(said.onlinecoopmax)];
  const isOnScreen = (said.offlinecoop || offline !== null) && placeOffline(game, said, offline ?? several(said.offlinemax), typeOf) === "screen";
  const most = { screen: isOnScreen ? (offline ?? 2) : 0, online: said.onlinecoop || online !== null ? (online ?? 2) : 0 };
  const teams = ways.filter(({ way }) => way === "together");
  return Object.entries(TEAMS).flatMap(([team, { place, least }]) => {
    const wish = team.replace("team-of-", "");
    if (most[place] >= least && plays.includes(wish)) return [team];
    const isPossible = plays.includes(wish) || plays.includes(PERHAPS + wish);
    const isOpen = teams.some((way) => (way.place === place || way.place === "unknown") && (way.players ?? least) >= least);
    return isPossible && isOpen ? [PERHAPS + team] : [];
  });
}

function wishesOf(game: Playable, typeOf: TypeOf): { ways: WayToPlay[]; plays: string[] } {
  const ways = waysToPlay(game, typeOf);
  const plays = forGroups(ways);
  return { ways, plays: [...plays, ...forTeams(game, typeOf, ways, plays)] };
}

type Form = Omit<Playable, "genres">;

/** A different place isn't a denial. A stated maximum for this place can be. */
function tooFew(play: string, limits: ReturnType<typeof joinPlatforms>): boolean {
  if (play === "many-online") return false;
  const team = TEAMS[play as keyof typeof TEAMS];
  const count = (team ?? ASKED[play as keyof typeof ASKED])?.least ?? Number.parseInt(play, 10);
  const [all, inTeam] = (play.endsWith("-online") ? [limits.onlinemax, limits.onlinecoopmax] : [limits.offlinemax, limits.offlinecoopmax]).map((most) => most ?? 0) as [number, number];
  const max = team ? inTeam || all : Math.max(all, inTeam);
  return max > 0 && max < count;
}

/** Missing records inherit the game. A port can supply its own evidence. */
export function playFilters(all: Playable, forms: Form[], typeOf: TypeOf) {
  const { ways, plays } = wishesOf(all, typeOf);
  const company = plays.filter((play) => play !== "alone" && play !== "perhaps-alone");
  if (company.length === 0 && all.multiplayer.length === 0) return { ways, plays };
  for (const id of all.platforms) {
    const local = forms.filter((form) => form.platforms.length === 1 && form.platforms[0] === id);
    const multiplayer = forms.flatMap((form) => form.multiplayer.filter((row) => row.platform === id || (row.platform == null && local.includes(form))));
    if (multiplayer.length === 0) {
      for (const play of company) plays.push(`${id}:${play}`);
      continue;
    }
    const limits = joinPlatforms(multiplayer);
    const modes = local.flatMap((form) => form.modes);
    if (limits.splitscreen) modes.push(GAME_MODE.splitScreen);
    const { plays: here } = wishesOf({ modes, multiplayer, genres: all.genres, platforms: [id] }, typeOf);
    // A larger LAN game elsewhere can mask a smaller split screen in the totals.
    const wishes = new Set(company.map((play) => play.replace(/^perhaps-/, "")));
    for (const play of here) {
      if (play !== "alone" && !play.startsWith(PERHAPS)) wishes.add(play);
    }
    for (const wish of wishes) {
      if (tooFew(wish, limits)) continue;
      // The game mode itself establishes that an MMO has a crowd.
      const definite = here.includes(wish) || wish === "many-online";
      plays.push(`${id}:${definite ? "" : PERHAPS}${wish}`);
    }
  }
  return { ways, plays };
}

/** A single indexed lookup, including when several platform IDs share a slug. */
export function canPlay(sql: Queryable, play: Play, perhaps: boolean, platforms?: number[]): Fragment {
  const key = perhaps ? PERHAPS + play : play;
  const keys = platforms && play !== "alone" ? platforms.map((id) => `${id}:${key}`) : [key];
  return sql`c.plays && ${keys}::text[]`;
}

/** Count just the choices on the menu, using the same index as the lists. */
export async function countPlays(sql: Queryable): Promise<Record<keyof typeof PLAY_MENU, number>> {
  const counts = await sql<{ play: string; games: number }[]>`
    select play, (select count(*)::int from catalog where not erotic and plays @> array[play]) as games
    from unnest(${Object.keys(PLAY_MENU)}::text[]) play`;
  return Object.fromEntries(counts.map(({ play, games }) => [play, games])) as Record<keyof typeof PLAY_MENU, number>;
}
