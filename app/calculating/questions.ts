import type { Database } from "../../core/db/client.ts";
import { allByFeel, type FeelQuery } from "../../core/feel/index.ts";
import type { TasteForm } from "../../core/taste/verdicts.ts";
import { askByFeel, type FeelAnswer, queryFor } from "../feel/ideas.server.ts";
import type { Among, Mix } from "../feel/query.ts";
import { gamesFor, gamesToAsk, matchFor, ownFit } from "../taste/answers.server.ts";

/** Which games to ask about: those on the table stay there, and those that were passed over don't come back. */
interface Asking {
  form: TasteForm;
  table: number[];
  passed: number[];
  count: number;
  deal: number | null;
}

interface Search {
  mix: Mix;
  page: number;
}

/**
 * Everything that is compared with all games, and so runs in a worker. What
 * goes in and comes out is plain data. Tests and commands can call the same
 * functions without one.
 */
export const QUESTIONS = {
  games: (sql: Database, { form, among, kind }: { form: TasteForm; among: Among; kind: number | null }, signal?: AbortSignal) => gamesFor(sql, form, { among, kind, signal }),
  ask: (sql: Database, { form, ...asking }: Asking, signal?: AbortSignal) => gamesToAsk(sql, form, asking, signal),
  match: (sql: Database, { form, id }: { form: TasteForm; id: number }, signal?: AbortSignal) => matchFor(sql, form, id, signal),
  /** The wall of a search. With one word alone its games come as they stand on the planet, and the page knows that order. */
  feel: (sql: Database, { mix, page, examples }: Search & { examples?: number[] }) => askByFeel(sql, mix, page, { examples }),
  /** What a search like "games like Zelda" finds: the games by their number, the likest first. */
  alike: (sql: Database, query: FeelQuery) => allByFeel(sql, query),
  /** All games that fit a sentence, for the planet of all games and for "Top games". */
  allOf: (sql: Database, { mix }: { mix: Mix }) => allByFeel(sql, queryFor(mix, 1)),
  /** The same for somebody. Null while too little is known about them. */
  feelForMe: async (sql: Database, { mix, page, form }: Search & { form: TasteForm }, signal?: AbortSignal): Promise<FeelAnswer | null> => {
    const own = await ownFit(sql, form, signal);
    return own && askByFeel(sql, mix, page, { own });
  },
  /** All of them for somebody, for the planet of words. */
  allForMe: async (sql: Database, { mix, form }: { mix: Mix; form: TasteForm }, signal?: AbortSignal): Promise<number[] | null> => {
    const own = await ownFit(sql, form, signal);
    return own && allByFeel(sql, queryFor(mix, 1), { own });
  },
};

export type Questions = typeof QUESTIONS;
export type What = keyof Questions;
export type AskedWith<Name extends What> = Parameters<Questions[Name]>[1];
export type AnswerTo<Name extends What> = Awaited<ReturnType<Questions[Name]>>;
/** A question on its way to a worker. */
export type Question = { [Name in What]: { what: Name; with: AskedWith<Name> } }[What];
