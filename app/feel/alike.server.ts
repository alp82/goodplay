import type { Database } from "../../core/db/client.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import { tellShared } from "../../core/feel/shared.ts";
import { judgedAs } from "./judged.server.ts";
import { wishText } from "./query.ts";
import { WORDS } from "./words.ts";

/** What two games have in common in how they feel, and where the other one goes further. */
export interface Alike {
  both: string[];
  /** Such as "more humor". */
  more: string | null;
}

const IN_COMMON = 2;
/** So much further apart, on the scale from 0 to 10, is a difference somebody notices. */
const FURTHER = 5;

/** For every one of these games that has a fingerprint, like the game itself: why it is alike. */
export async function alike(sql: Database, gameId: number, others: number[]): Promise<Record<number, Alike>> {
  const feel = await readFeel(sql);
  if (!feel || others.length === 0) return {};
  const judged = await judgedAs(sql, [gameId, ...others]);
  const own = feel.prints.row.get(judged(gameId));
  if (own === undefined) return {};
  return Object.fromEntries(others.flatMap((id) => {
    const row = feel.prints.row.get(judged(id));
    if (row === undefined || row === own) return [];
    const both = tellShared(feel, [own], row, { count: IN_COMMON }).flatMap((column) => WORDS.get(feel.prints.aspects[column]!.address)?.text ?? []);
    return both.length > 0 ? [[id, { both, more: goesFurther(feel, own, row) }]] : [];
  }));
}

/** What the other game has a lot more of. */
function goesFurther({ prints, likeness }: Feel, own: number, other: number): string | null {
  const further = prints.aspects.flatMap(({ address }, column) => {
    const [here, there] = [prints.value(own, column), prints.value(other, column)];
    if (!WORDS.get(address)?.byDegree || here === null || there === null || there - here < FURTHER) return [];
    return [{ address, by: likeness.standsOut(other, column) - likeness.standsOut(own, column) }];
  });
  const most = further.toSorted((a, b) => b.by - a.by)[0];
  return most && most.by > 0 ? wishText({ key: most.address, amount: "more" }, true, {}) : null;
}
