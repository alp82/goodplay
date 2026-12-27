import type { Database } from "../../core/db/client.ts";
import type { Fingerprints } from "../../core/feel/fingerprints.ts";
import { pickTelling } from "../../core/feel/index.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import { areaOf } from "./areas.ts";
import { chance } from "./chance.ts";
import type { OwnWord } from "./own-areas.server.ts";
import type { Round } from "./rounds.ts";
import { WORDS } from "./words.ts";

export interface RiddleGame {
  id: number;
  name: string;
  slug: string;
  coverImageId: string;
  releaseYear: number | null;
}

/** Cards about one well-known game, and the games of which it is one. */
export interface Riddle {
  /** From what many games have to what hardly any other one has. */
  cards: OwnWord[];
  games: RiddleGame[];
  answer: number;
}

/** A game that can be asked for, with its row in the table of fingerprints. */
export type Famous = RiddleGame & { row: number; series: number[] };

/** So many of the best known games are in it. */
const FAMOUS = 500;
/** In days. Hardly anybody knows yet how a newer game feels. */
const OUT_FOR = 365;
const CARDS = 6;
/** The cards come from so many of the words that tell most about the game. */
const TELLING = 16;
/** From the first on its card can't be doubted. From the second on a wrong game has it too, and up to the third it clearly doesn't. */
const [ABOUT_IT, HAS_IT, LACKS_IT] = [7, 6, 2];
/** How many cards, from the first on, should also fit each of the wrong games. So they fall away one after the other. */
const FIT_WRONG_ONES = [4, 3, 3, 2];
/** So many cards speak clearly against each wrong game. With one, somebody who sees that game differently would be cheated. */
const AGAINST = 2;
/** A place or a creature helps only when at most this share of the games has it. "In a forest" are half of them. */
const FEW = 0.08;
/** Nobody can say of a game that it has no harbor, so only so many cards are such places and creatures. */
const MOST_PLACES = 2;

/** Words that are true and don't help to guess, because they are a matter of taste or most games claim them. */
export const NO_HELP: ReadonlySet<string> = new Set(
  [
    "feel.tension feel.power feel.triumph feel.flow feel.curiosity feel.satisfying feel.cool feel.adrenaline feel.wonder feel.unease feel.encouraged feel.hope feel.playfulness feel.over_the_top feel.food_for_thought",
    "fight.amount controls.reactions controls.precision controls.heft controls.impact controls.tight controls.pace controls.momentum controls.physical challenge.difficulty challenge.mastery challenge.brain",
    "shape.linear shape.set_pieces shape.stages shape.replay shape.new_ideas shape.one_idea shape.quiet_stretches shape.vast shape.dense shape.sandbox",
    "freedom.approach freedom.order freedom.experiments freedom.foreseen freedom.simulated freedom.living_world freedom.stories_happen freedom.role think.tactics think.strategy think.optimizing",
    "story.importance story.characters story.lore story.told_by_places story.own_hero story.personal story.villain story.dialogue story.world_at_stake story.complexity story.open_to_interpretation story.twists story.slow_burn story.unreliable",
    "people.talking growth.roster growth.synergies growth.new_abilities growth.collecting growth.within_round together.different_roles together.teamwork together.party together.against",
    "look.colorful look.gloomy look.beautiful_places look.stylized look.spectacle look.animated look.lifelike look.minimal look.darkness world.realistic world.modern world.past world.wilderness world.other_realities",
    "theme.right_and_wrong theme.meaning theme.heroism theme.politics theme.fate theme.humanity theme.mind theme.survival theme.obsession theme.machines theme.guilt",
    // Another word says the same: magic, undead, choices that matter, making friends.
    "fight.powers any.zombies freedom.moral_choices theme.friendship",
    // Broad words. The narrow ones say it better.
    "any.multiplayer any.horror any.magic any.war any.space any.robots any.animals any.queer any.love any.puzzles",
    // So many games let one choose who one is, and "simple shapes" can be anything.
    "lead.who.woman look.technique.low_poly",
  ].flatMap((line) => line.split(" ")),
);
/** What one hears, when it takes place and whom it is good for can't be seen from outside. */
const NOT_ON_A_CARD = /^(?:sound|good_for|asks|warnings|world\.season)\./;

const kept = new WeakMap<Fingerprints, Promise<Famous[]>>();

function famousGames(sql: Database, prints: Fingerprints): Promise<Famous[]> {
  let games = kept.get(prints);
  if (!games) {
    games = sql<Omit<Famous, "row">[]>`
      select c.game_id as id, c.name, c.slug, c.cover_image_id as "coverImageId", c.release_year as "releaseYear", g.series_ids || g.franchise_ids as series
      from catalog c join games g on g.id = c.game_id
      where c.game_id = any(${prints.gameIds}::int[]) and c.cover_image_id is not null and not c.erotic and c.release_date < current_date - ${OUT_FOR}::int
      order by c.popularity desc, c.game_id limit ${FAMOUS}`.then((all) =>
      all.flatMap((game) => {
        const row = prints.row.get(game.id);
        return row === undefined ? [] : [{ ...game, row }];
      }),
    );
    kept.set(prints, games);
    // The next one asks again.
    games.catch(() => kept.delete(prints));
  }
  return games;
}

/** A list without these words, such as the one of the demo, has no riddles. */
export async function canGuess(sql: Database): Promise<boolean> {
  const feel = await readFeel(sql);
  return feel !== null && [...WORDS.keys()].filter((key) => isOnCards(key) && feel.prints.column.has(key)).length >= TELLING;
}

/** The riddle of a round, or of the next one in its deck where no fair one can be made of its game. Null when the deck is through. */
export async function findRiddle(sql: Database, { deck, number }: Round): Promise<{ round: Round; riddle: Riddle } | null> {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const famous = await famousGames(sql, feel.prints);
  // By chance for each game alone, so that one more famous game leaves the others where they are.
  const order = famous.map((game) => ({ game, by: chance(deck, game.id) })).toSorted((a, b) => a.by - b.by);
  for (let at = number; at <= order.length; at += 1) {
    const riddle = riddleAbout(feel, famous, order[at - 1]!.game, deck);
    if (riddle) return { round: { deck, number: at }, riddle };
  }
  return null;
}

/** Six cards about a game, and four wrong games that they rule out one after the other. Null where that isn't fair. */
export function riddleAbout(feel: Feel, famous: Famous[], game: Famous, deck: string): Riddle | null {
  const { prints } = feel;
  const cards = cardsFor(feel, famous, game);
  if (cards.length < CARDS) return null;
  const others = famous
    .filter((other) => other.id !== game.id && !isRelated(other, game) && !cards.some(({ word }) => isNamed(other.name, englishOf(word))))
    // What nobody could judge speaks neither for a game nor against it.
    .filter(({ row }) => cards.filter(({ column, byDegree }) => byDegree && (prints.value(row, column) ?? HAS_IT) <= LACKS_IT).length >= AGAINST)
    .map((other) => ({ other, fits: cards.findIndex(({ column }) => (prints.value(other.row, column) ?? LACKS_IT) < HAS_IT), by: chance(deck, game.id, other.id) }))
    .toSorted((a, b) => a.by - b.by);
  const wrong: Famous[] = [];
  for (const wanted of FIT_WRONG_ONES) {
    const [next] = others
      .filter(({ other, fits }) => fits > 0 && !wrong.some((one) => one.id === other.id || isRelated(one, other)))
      .toSorted((a, b) => Math.abs(a.fits - wanted) - Math.abs(b.fits - wanted));
    if (!next) return null;
    wrong.push(next.other);
  }
  const games = [...wrong, game].map((one) => ({ one, by: chance(deck, "place", game.id, one.id) })).toSorted((a, b) => a.by - b.by);
  return { cards: cards.map(({ word }) => word), games: games.map(({ one: { row: _, series: __, ...shown } }) => shown), answer: game.id };
}

interface Card {
  word: OwnWord;
  column: number;
  byDegree: boolean;
  weight: number;
  /** The share of the famous games that have it. */
  share: number;
}

/** The words that tell most about a game, from what many others have to what hardly any has. */
function cardsFor({ prints, likeness }: Feel, famous: Famous[], game: Famous): Card[] {
  const words = [...WORDS.values()].flatMap(({ key, text, en, byDegree, offered }): Card[] => {
    const [column, area] = [prints.column.get(key), areaOf(key)];
    // The words that are offered as ideas are those that anybody understands.
    if (column === undefined || !area || !offered.more || !isOnCards(key) || isNamed(game.name, en)) return [];
    const score = prints.value(game.row, column) ?? 0;
    if (score < ABOUT_IT) return [];
    const share = famous.filter(({ row }) => (prints.value(row, column) ?? 0) >= HAS_IT).length / famous.length;
    if (!byDegree && share > FEW) return [];
    return [{ word: { key, text, area }, column, byDegree, share, weight: likeness.standsOut(game.row, column) * (score / 10) ** 1.5 }];
  });
  const telling = pickTelling(prints, words, { count: TELLING, perGroup: 3 }).toSorted((a, b) => b.share - a.share);
  if (telling.length < CARDS) return [];
  // From each part of the way, from common to rare, the one that tells most.
  const upTo = (part: number) => Math.round((part * telling.length) / CARDS);
  const cards: Card[] = [];
  for (let part = 0; part < CARDS; part += 1) {
    const isFull = cards.filter(({ byDegree }) => !byDegree).length >= MOST_PLACES;
    const [best] = telling.slice(upTo(part), upTo(part + 1)).filter(({ byDegree }) => byDegree || !isFull).toSorted((a, b) => b.weight - a.weight);
    if (best) cards.push(best);
  }
  return cards;
}

/** Most games have an English name. And so a round has the same games in both languages. */
const englishOf = ({ key, text }: OwnWord): string => WORDS.get(key)?.en ?? text;
const isOnCards = (key: string) => !NOT_ON_A_CARD.test(key) && !NO_HELP.has(key);
const isRelated = (one: Famous, other: Famous) => one.series.some((id) => other.series.includes(id));

const SMALL_WORDS = new Set(["the", "with", "for", "and", "you", "your", "things"]);
const wordsIn = (text: string) => text.toLowerCase().split(/[^\p{L}\d]+/u);

/** Whether a name says what stands on a card. "Zombies" gives Plants vs. Zombies away, and leads there when it is wrong. */
export function isNamed(name: string, card: string): boolean {
  const said = wordsIn(card).filter((word) => word.length > 2 && !SMALL_WORDS.has(word)).map((word) => word.replace(/(?:ies|es|s)$/, ""));
  return said.some((stem) => wordsIn(name).some((word) => word.startsWith(stem)));
}
