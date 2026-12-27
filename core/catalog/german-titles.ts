import type { Database } from "../db/client.ts";
import { inCommon } from "../in-common.ts";
import { sureIds } from "../matching/counts.ts";
import { normalizeName } from "./names.ts";

/**
 * What games are called in German. IGDB says it beside some of their other
 * names. For games that everybody knows people have also written down their own
 * translations there, such as "Meer der Diebe", and nobody ever sold one under
 * these. So such a game needs a second word for it: Wikidata's, or a person's.
 */

/** From this popularity on a game needs it. Below, hardly any title is made up. */
const WELL_KNOWN = 25;
/** Looked up by hand on 27 December 2026: these were sold in Germany under the title that IGDB says, and Wikidata doesn't know it. By their slugs. */
const SOLD_SO = new Set(
  ("pokemon-black-version pokemon-white-version pokemon-sword pokemon-shield pokemon-black-version-2 pokemon-white-version-2 pokemon-lets-go-eevee pokemon-shining-pearl " +
    "command-conquer command-conquer-tiberian-sun the-lord-of-the-rings-the-return-of-the-king the-lord-of-the-rings-the-two-towers the-lord-of-the-rings-the-fellowship-of-the-ring dishonored-2 " +
    "ni-no-kuni-ii-revenant-kingdom--1 ni-no-kuni-wrath-of-the-white-witch-remastered lego-the-hobbit devil-may-cry-3-dantes-awakening-special-edition sky-children-of-the-light back-to-the-future-the-game " +
    "kirby-and-the-amazing-mirror kirby-squeak-squad kirby-canvas-curse kirby-and-the-forgotten-land sly-cooper-thieves-in-time plants-vs-zombies-battle-for-neighborville star-wars-episode-i-the-phantom-menace the-plucky-squire " +
    "construction-simulator indiana-jones-and-the-last-crusade-the-graphic-adventure disneys-the-jungle-book--3 a-bugs-life--2 the-spongebob-squarepants-movie the-sims-2-castaway the-sims-castaway-stories " +
    "transformers-revenge-of-the-fallen marvel-contest-of-champions pokepark-wii-pikachu-s-adventure king-s-quest-vi-heir-today-gone-tomorrow over-the-hedge lego-island-2-the-bricksters-revenge finding-nemo--3 " +
    "championship-manager-season-01-02 where-in-the-world-is-carmen-sandiego wheres-my-water the-temple-of-elemental-evil phantasmagoria-2-a-puzzle-of-flesh emperor-rise-of-the-middle-kingdom yu-gi-oh-the-sacred-cards " +
    "disneys-chicken-little--1 atelier-yumia-the-alchemist-of-memories-and-the-envisioned-land drakensang-the-river-of-time " +
    "who-wants-to-be-a-millionaire dragon-quest-vi-realms-of-revelation paper-mario-the-thousand-year-door--1 secrets-of-the-ark-a-broken-sword-game james-bond-007-quantum-of-solace teenage-mutant-ninja-turtles-ii-the-arcade-game pokken-tournament-dx").split(" "),
);
/** What IGDB calls a German title and is one in another language, of another game, or cut short. */
const NOT_GERMAN = new Set(["Aventuras em Tongo Bongo", "Super-Zeeslag", "YO-KAI WATCH 2: Droomfantomen", "nintendogs + cats: Toypoedel & nieuwe vrienden", "Juego de Viaje para Dummies", "Mumin: Och Den Stora Hostfesten", "Hugo i Sneen", "UFO ROBOT GOLDORAK - The Feast of the Wolves", "Inazuma Eleven: Helden der", "Landwirtschafts-Sim. 15", "Sly Cooper: Chasing Time", "See Saw", "Mafia Online mit Video-Chat"]);

export interface NamedInGerman {
  slug: string;
  name: string;
  popularity: number;
  /** What IGDB calls its German titles. */
  titles: { title: string; isAlternative: boolean }[];
  /** All names that Wikidata has for it, or null when it has no such game. */
  wikidata: { name: string; language: string }[] | null;
}

const LEAST_LETTERS = 4;
const plainly = (name: string): string => normalizeName(name.replace(/[™®©]/g, "").replace(/ß/g, "ss"));

/** Whether Wikidata has this title too, or a German one with the same words of its own: "Pokémon Feuerrote Edition" for "Pokémon Feuerrot". */
function isAgreed(title: string, { name, wikidata }: NamedInGerman): boolean {
  const said = plainly(title);
  if (wikidata?.some((other) => plainly(other.name) === said)) return true;
  const english = new Set(plainly(name).split(" "));
  const own = said.split(" ").filter((word) => word.length >= LEAST_LETTERS && !english.has(word));
  const german = (wikidata ?? []).filter(({ language }) => language.startsWith("de")).map((other) => plainly(other.name).split(" "));
  return own.length > 0 && german.some((words) => own.every((word) => words.some((one) => one.startsWith(word.slice(0, Math.max(LEAST_LETTERS, word.length - 2))))));
}

/** The title that a German page shows, or null when the game keeps its own. */
export function germanTitle(game: NamedInGerman): string | null {
  const titles = game.titles.map(({ title, isAlternative }) => ({ title: title.replace(/[™®©]/g, "").replace(/\s+/g, " ").trim(), isAlternative }))
    .filter(({ title }) => !NOT_GERMAN.has(title) && plainly(title) !== plainly(game.name))
    .map((one) => ({ ...one, isAgreed: isAgreed(one.title, game) }))
    .filter((one) => one.isAgreed || game.popularity < WELL_KNOWN || SOLD_SO.has(game.slug));
  // Of several the one that both know, and then the shortest, because a longer one has a line from the box behind it.
  const [best] = titles.toSorted((a, b) => Number(b.isAgreed) - Number(a.isAgreed) || Number(a.isAlternative) - Number(b.isAlternative) || a.title.length - b.title.length || (a.title < b.title ? -1 : 1));
  return best?.title ?? null;
}

export async function readGermanTitles(sql: Database): Promise<{ id: number; name: string; title: string }[]> {
  const games = await sql<(NamedInGerman & { id: number })[]>`
    select c.game_id as id, c.slug, c.name, c.popularity,
      json_agg(json_build_object('title', a.name, 'isAlternative', a.comment ilike '%alternative%')) as titles,
      (select json_agg(json_build_object('name', n.name, 'language', n.language)) from ${sureIds(sql, "wikidata")} e
        join wikidata_names n on n.item = e.external_id where e.game_id = c.game_id) as wikidata
    from alternative_names a join catalog c using (game_id)
    where a.comment ~* '^german\\M' group by c.game_id`;
  return games.flatMap((game) => {
    const title = germanTitle(game);
    return title === null ? [] : [{ id: game.id, name: game.name, title }];
  });
}

export interface GermanTitles {
  /** By the number of a game. */
  of: ReadonlyMap<number, string>;
  /** By their own names, for a place that has no more than that. */
  byName: ReadonlyMap<string, string>;
  /** As `normalizeName` writes them. */
  all: ReadonlySet<string>;
}

/** New ones come with an import, and nobody tells the site. In milliseconds. */
const LOOK_AGAIN_AFTER = 600_000;
const kept = inCommon("German titles", () => new WeakMap<Database, { titles: Promise<GermanTitles>; lookedAt: number }>());

/** They stay in memory, because every German page asks for them. When they get old, whoever asks still gets them at once. */
export function germanTitles(sql: Database): Promise<GermanTitles> {
  const own = kept.get(sql);
  if (own && performance.now() - own.lookedAt < LOOK_AGAIN_AFTER) return own.titles;
  const reading = readGermanTitles(sql).then((games) => ({
    of: new Map(games.map(({ id, title }) => [id, title])), byName: new Map(games.map(({ name, title }) => [name, title])), all: new Set(games.map(({ title }) => normalizeName(title))),
  }));
  const titles = own ? own.titles : reading;
  const now = { titles, lookedAt: performance.now() };
  kept.set(sql, now);
  reading.then(() => (now.titles = reading), () => {
    if (!own) kept.delete(sql);
  });
  return titles;
}
