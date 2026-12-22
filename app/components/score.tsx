import type { GameCard } from "../../core/catalog/search.ts";
import { missingScoreText, wholeScore } from "../../core/scoring/words.ts";
import { useMadeUp } from "../root";

type Scored = Pick<GameCard, "scoreState" | "combined" | "critics" | "players">;

/** Marks a number as invented. It belongs beside every score that doesn't go through `Score`. */
export function MadeUp() {
  return useMadeUp() && <small className="made-up"> made up</small>;
}

/**
 * The combined score, or why there is none. A side that stands alone is named
 * as such, so it can't be taken for the combined score.
 */
export function Score({ game }: { game: Scored }) {
  const missing = missingScoreText(game.scoreState);
  const side = game.critics ?? game.players;
  return (
    <span className="score" data-state={game.scoreState}>
      {missing === null ? (
        <strong className="score-value">
          <span className="visually-hidden">Score </span>
          {wholeScore(game.combined!)}
        </strong>
      ) : (
        <span className="score-missing">
          {missing}
          {side !== null && `: ${wholeScore(side)}`}
        </span>
      )}
      <MadeUp />
    </span>
  );
}
