import { normalizeName } from "../catalog/names.ts";
import { countSlips } from "../catalog/spelling.ts";
import type { Database } from "../db/client.ts";
import { readCards } from "./search.ts";
import type { GameCard } from "../catalog/search.ts";
import type { Aspect } from "./aspects.ts";
import { readFeel } from "./memory.ts";

/** An aspect with what a list of suggestions needs. */
export interface FoundAspect extends Aspect {
  /** How many games have it. */
  games: number;
  /** The word that led to it when its label doesn't show why, such as "boat" for "Ship". */
  matched: string | null;
}

/** The whole list by group, for choosing without typing. */
export async function getAspects(sql: Database): Promise<{ key: string; label: string; aspects: FoundAspect[] }[]> {
  const all = await countedAspects(sql);
  return [...Map.groupBy(all, ({ group }) => group.key).values()].map((aspects) => ({ ...aspects[0]!.group, aspects }));
}

/** The aspects that a word or two could mean, the best match first. Misspellings are forgiven. */
export async function findAspects(sql: Database, text: string, options: { count?: number } = {}): Promise<FoundAspect[]> {
  const typed = normalizeName(text.slice(0, 100));
  if (!typed) return [];
  const all = await countedAspects(sql);
  return all
    .map((aspect) => ({ aspect, quality: matchQuality(typed, aspect) }))
    .filter(({ quality }) => quality > 0)
    .toSorted((a, b) => b.quality - a.quality || b.aspect.games - a.aspect.games)
    .slice(0, options.count ?? 8)
    .map(({ aspect }) => aspect);
}

/** What a sentence such as "like Oxenfree, but with more puzzles and no fighting" asks for. */
export interface Understood {
  like: GameCard[];
  more: FoundAspect[];
  less: FoundAspect[];
  /** The parts that nothing fits, as they were typed. */
  left: string[];
}

/** Reads a whole sentence. Every part of it is a game to start from, a wish for more or a wish for less. */
export async function understand(sql: Database, text: string): Promise<Understood> {
  const understood: Understood = { like: [], more: [], less: [], left: [] };
  const parts = text.slice(0, 300).split(/[,;.]|\b(?:but|and|with)\b/i).map((part) => part.trim()).filter(Boolean);
  for (const part of parts) {
    const game = /^(?:something |games? )?like (.+)$/i.exec(part)?.[1];
    if (game) {
      const [row] = await sql<{ id: number }[]>`
        select c.game_id as id from search_names s join catalog c using (game_id)
        where s.normalized = ${normalizeName(game)} order by c.popularity desc limit 1`;
      if (row) understood.like.push(...(await readCards(sql, [row.id])).values());
      else understood.left.push(part);
      continue;
    }
    const less = /^(?:no|not|without|less|fewer|never)\b/i.test(part);
    const words = part.replace(/^(?:no|not|without|less|fewer|never|more|a lot of|lots of|something|in|on|a|an|the)\b/gi, "").replace(/^\s*(?:a|an|the|too)\b/i, "").trim();
    const [best] = await findAspects(sql, words, { count: 1 });
    if (best) understood[less ? "less" : "more"].push(best);
    else understood.left.push(part);
  }
  return understood;
}

async function countedAspects(sql: Database): Promise<FoundAspect[]> {
  const feel = await readFeel(sql);
  if (!feel) return [];
  const { prints } = feel;
  return prints.aspects.map((aspect, column) => {
    let games = 0;
    for (let row = 0; row < prints.size; row += 1) if ((prints.value(row, column) ?? 0) >= 3) games += 1;
    return { ...aspect, games, matched: null };
  });
}

function matchQuality(typed: string, { label, address }: Aspect): number {
  const names = [normalizeName(label), normalizeName(address.split(".").at(-1)!)];
  if (names.includes(typed)) return 4;
  if (names.some((name) => ` ${name}`.includes(` ${typed}`))) return 3;
  const words = names.flatMap((name) => name.split(" ")).filter((word) => word.length >= 4);
  if (typed.length >= 4 && words.some((word) => typed.startsWith(word) || countSlips(word, typed) <= (typed.length < 6 ? 1 : 2))) return 2;
  return 0;
}
