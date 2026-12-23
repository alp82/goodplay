import type { Database } from "../../core/db/client.ts";
import type { Fingerprints } from "../../core/feel/fingerprints.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import { areaOf } from "./areas.ts";
import { PLENTY } from "./ideas.server.ts";
import type { OwnWord } from "./own-words.server.ts";
import { type Drawn, type Pile, PILE_NAMES, PILES } from "./piles.ts";
import { WORDS } from "./words.ts";

export interface DrawnGame {
  id: number;
  name: string;
  slug: string;
  coverImageId: string;
  releaseYear: number | null;
}
type Known = DrawnGame & { row: number };

/** So many of the best known games are in it. A card should lead to something that one can find. */
const HEARD_OF = 2500;
/** At least so many games are left after the first, the second and the third card. */
const LEFT = [40, 14, 3] as const;
const MOST = 5;

const kept = new WeakMap<Fingerprints, Promise<Known[]>>();

function knownGames(sql: Database, prints: Fingerprints): Promise<Known[]> {
  let games = kept.get(prints);
  if (!games) {
    games = sql<DrawnGame[]>`
      select c.game_id as id, c.name, c.slug, c.cover_image_id as "coverImageId", c.release_year as "releaseYear" from catalog c
      where c.game_id = any(${prints.gameIds}::int[]) and c.cover_image_id is not null and not c.erotic order by c.popularity desc, c.game_id limit ${HEARD_OF}`
      .then((all) => all.map((game) => ({ ...game, row: prints.row.get(game.id)! })));
    kept.set(prints, games);
    // The next one asks again.
    games.catch(() => kept.delete(prints));
  }
  return games;
}

const cardsIn = ({ prints }: Feel, pile: Pile) => [...WORDS.values()].filter(({ key, offered }) => offered.more && PILES[pile].holds.test(key) && prints.column.has(key));

/** A list without these words, such as the one of the demo, has no cards. */
export async function canDraw(sql: Database): Promise<boolean> {
  const feel = await readFeel(sql);
  return feel !== null && PILE_NAMES.every((pile) => cardsIn(feel, pile).length > 0);
}

/** What lies on the table, and once a card of every pile does, the games that have all of it. */
export async function readTable(sql: Database, drawn: Drawn): Promise<{ table: Partial<Record<Pile, OwnWord>>; games: DrawnGame[] }> {
  const feel = await readFeel(sql);
  if (!feel) return { table: {}, games: [] };
  const table = Object.fromEntries(PILE_NAMES.flatMap((pile) => {
    const word = cardsIn(feel, pile).find(({ key }) => key === drawn[pile]);
    return word ? [[pile, { key: word.key, text: word.text, area: areaOf(word.key) } satisfies OwnWord]] : [];
  }));
  const keys = Object.values(table).map(({ key }) => key);
  if (keys.length < PILE_NAMES.length) return { table, games: [] };
  const games = (await knownGames(sql, feel.prints)).filter(({ row }) => keys.every((key) => hasPlenty(feel, row, key)));
  return { table, games: games.slice(0, MOST).map(({ row: _, ...game }) => game) };
}

/** Turns over the next card of these piles. Each goes with those that lie there, so that there is always a game that has them all. */
export async function drawCards(sql: Database, drawn: Drawn, piles: Pile[]): Promise<Drawn> {
  const feel = await readFeel(sql);
  if (!feel) return drawn;
  const known = await knownGames(sql, feel.prints);
  const next = { ...drawn };
  for (const pile of piles) delete next[pile];
  for (const pile of piles) {
    const others = Object.values(next).filter((key) => feel.prints.column.has(key));
    const left = known.filter(({ row }) => others.every((key) => hasPlenty(feel, row, key)));
    const cards = cardsIn(feel, pile)
      .filter(({ key }) => key !== drawn[pile])
      .map(({ key }) => ({ key, games: left.filter(({ row }) => hasPlenty(feel, row, key)).length }));
    const fits = [LEFT[others.length] ?? 1, 2, 1].map((least) => cards.filter(({ games }) => games >= least)).find((some) => some.length > 0);
    const card = fits?.[Math.floor(Math.random() * fits.length)] ?? drawn[pile];
    if (card) next[pile] = typeof card === "string" ? card : card.key;
  }
  return next;
}

function hasPlenty({ prints }: Feel, row: number, key: string): boolean {
  return (prints.value(row, prints.column.get(key)!) ?? 0) >= PLENTY;
}
