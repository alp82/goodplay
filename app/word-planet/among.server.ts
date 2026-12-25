import { passing } from "../../core/catalog/charts.ts";
import { readCatalogQuery } from "../../core/catalog/query.ts";
import { sql } from "../database.server.ts";
import { amongParams, readAmong } from "../feel/query.ts";
import { wordPlanet } from "../word-planet.server.ts";

/** So many answers are kept, each for so long in milliseconds. */
const [KEPT, FRESH] = [60, 600_000];

/** Remembers what an address was answered with, because everybody who chooses the same platform asks the same. */
function keepFor<What>(read: (asked: string) => Promise<What>, isNothing: (found: What) => boolean): (asked: string) => Promise<What> {
  const kept = new Map<string, { answer: Promise<What>; at: number }>();
  return (asked) => {
    const known = kept.get(asked);
    if (known && performance.now() - known.at < FRESH) return known.answer;
    const answer = read(asked);
    if (kept.size >= KEPT) kept.clear();
    kept.set(asked, { answer, at: performance.now() });
    // While nobody can say it yet there is nothing, and the next one asks again.
    void answer.then((found) => isNothing(found) && kept.delete(asked), () => kept.delete(asked));
    return answer;
  };
}

const readGames = keepFor(async (asked) => {
  await wordPlanet.started;
  return new Set(await passing(sql, { ...readCatalogQuery(new URLSearchParams()), ...readAmong(new URLSearchParams(asked)), erotic: true }, [...(wordPlanet.games ?? [])]));
}, ({ size }) => size === 0);
const readFile = keepFor(async (asked) => wordPlanet.only(await readGames(asked.slice(asked.indexOf(" ") + 1))), (file) => file === null);

const askedIn = (params: URLSearchParams): string => String(new URLSearchParams(amongParams(readAmong(params))));

/** The games that Platform, Year and With whom leave on the planet of words, or null where nobody has chosen any of them. */
export async function gamesAmong(params: URLSearchParams): Promise<ReadonlySet<number> | null> {
  const asked = askedIn(params);
  return asked === "" ? null : readGames(asked);
}

/** The planet of words with only those on it, for the browser. `map` is the one whose numbers it has. */
export async function fileAmong(params: URLSearchParams, map: string): Promise<Uint8Array | null> {
  const asked = askedIn(params);
  return asked === "" ? null : readFile(`${map} ${asked}`);
}
