import { passing } from "../../core/catalog/charts.ts";
import { turnsFor } from "../../core/catalog/search.ts";
import type { Computer } from "../../core/computer/index.ts";
import type { Visitor } from "../calculating/ask.server.ts";
import { sql } from "../database.server.ts";
import { queryOf } from "../feel/found.server.ts";
import { isEmptyMix, type Mix, mixPart, readMix } from "../feel/query.ts";
import { keepAnswers } from "../keep-answers.server.ts";
import { gamesThatFeel } from "../wished.server.ts";
import { wordPlanet } from "../word-planet.server.ts";

/** Beside a sentence: only what there is for a computer. Which one stays unsaid, because the games are the same for all of them. */
const FOR_PC = "pc";

/** Which games a sentence, a platform, the years and with whom one plays leave on the planet of words. */
const readGames = keepAnswers(async (asked, visitor) => {
  await wordPlanet.started;
  if (!wordPlanet.games) return null;
  const params = new URLSearchParams(asked);
  const mix = readMix(params);
  const query = queryOf(mix, [], "both");
  return new Set(await passing(sql, query, isEmptyMix(mix) ? [...wordPlanet.games] : await gamesThatFeel(query, visitor), { forPc: params.has(FOR_PC) }));
});
const readFile = keepAnswers(async (asked, visitor) => {
  const games = await readGames(asked.slice(asked.indexOf(" ") + 1), visitor);
  return games && wordPlanet.only(games);
});

/** Whose taste it is only their browser knows, so this is what everybody gets. */
const askedOf = ({ me: _, ...mix }: Mix): string => mixPart(mix);

/** The games that the line leaves on the planet of words, or null where nobody has chosen anything. `forPc` keeps to those that there are for a computer. */
export async function gamesAmong(mix: Mix, visitor: Visitor, forPc = false): Promise<ReadonlySet<number> | null> {
  const asked = [askedOf(mix), ...(forPc ? [FOR_PC] : [])].filter(Boolean).join("&");
  return asked === "" ? null : ((await readGames(asked, visitor)) ?? new Set());
}

/** The planet of words with only those on it, for the browser. `map` is the one whose numbers it has. */
export async function fileAmong(mix: Mix, map: string, visitor: Visitor): Promise<Uint8Array | null> {
  const asked = askedOf(mix);
  return asked === "" ? null : readFile(`${map} ${asked}`, visitor);
}

/** The same for somebody's computer, with what runs well first. Nothing of that is kept. */
export async function fileFor(mix: Mix, computer: Computer, visitor: Visitor): Promise<Uint8Array | null> {
  const [games, turnOf] = await Promise.all([gamesAmong(mix, visitor, true), turnsFor(sql, computer)]);
  return games && wordPlanet.only(games, turnOf);
}
