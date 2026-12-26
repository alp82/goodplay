import type { Visitor } from "./calculating/ask.server.ts";

/** So many answers are kept, each for so long in milliseconds. */
const [KEPT, FRESH] = [60, 600_000];

/**
 * Remembers what an address was answered with, because everybody who chooses the same asks the same.
 * Nothing that says something about a person may stand in `asked`. Null is not known yet, and the next one asks again.
 */
export function keepAnswers<What>(read: (asked: string, visitor: Visitor) => Promise<What | null>): (asked: string, visitor: Visitor) => Promise<What | null> {
  const kept = new Map<string, { answer: Promise<What | null>; at: number }>();
  const answerTo = async (asked: string, visitor: Visitor): Promise<What | null> => {
    const known = kept.get(asked);
    if (known && performance.now() - known.at < FRESH) {
      // Whoever asked first may have left before there was an answer. That ends nothing for the others.
      return known.answer.catch((error: unknown) => {
        if (visitor.signal.aborted) throw error;
        return answerTo(asked, visitor);
      });
    }
    const answer = read(asked, visitor);
    if (kept.size >= KEPT) kept.clear();
    kept.set(asked, { answer, at: performance.now() });
    const forget = () => void (kept.get(asked)?.answer === answer && kept.delete(asked));
    void answer.then((found) => found === null && forget(), forget);
    return answer;
  };
  return answerTo;
}
