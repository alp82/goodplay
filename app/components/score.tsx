import type { ReactNode } from "react";
import type { GameCard } from "../../core/catalog/search.ts";
import { missingScoreText, wholeScore } from "../../core/scoring/words.ts";
import { useMadeUp } from "../root";

type Scored = Pick<GameCard, "scoreState" | "combined" | "critics" | "players">;

/** Marks a number as invented. It belongs beside every score that doesn't go through `Score`. */
export function MadeUp() {
  return (
    useMadeUp() && (
      <>
        {" "}
        <small className="made-up">made up</small>
      </>
    )
  );
}

/** The two halves run from the foot of the ring to its top: critics up the left, players up the right. */
const HALVES = { critics: "M50 92A42 42 0 0 1 50 8", players: "M50 92A42 42 0 0 0 50 8" } as const;
/** The round ends of a full half would touch the other one, so each starts and ends a little early. */
const [START, FULL] = [4, 92];

/** The score as a picture. It adds nothing to the words, so it is hidden from screen readers. */
export function Ring({ critics, players, children }: { critics: number | null; players: number | null; children?: ReactNode }) {
  const side = (name: keyof typeof HALVES, score: number | null) =>
    score !== null && (
      <path
        className={name}
        d={HALVES[name]}
        pathLength={100}
        style={{ strokeDasharray: `${((score * FULL) / 100).toFixed(1)} 200`, strokeDashoffset: -START }}
      />
    );
  return (
    <span className="ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx={50} cy={50} r={42} />
        {side("critics", critics)}
        {side("players", players)}
      </svg>
      {children}
    </span>
  );
}

/**
 * The combined score, or why there is none. A side that stands alone is named
 * as such and wears its own color, so it can't be taken for the combined score.
 * A `line` has the number beside a small ring, a `ring` has it inside.
 */
export function Score({ game, look = "line" }: { game: Scored; look?: "line" | "ring" }) {
  const { combined, critics, players, scoreState } = game;
  const missing = missingScoreText(scoreState);
  const side = critics ?? players;
  const sides = missing === null && side === null ? { critics: combined, players: combined } : { critics, players };
  const number =
    missing === null ? (
      <strong className="score-value">
        <span className="visually-hidden">Score </span>
        {wholeScore(combined!)}
      </strong>
    ) : null;

  if (look === "ring") {
    return (
      <span className="score score-ring" data-state={scoreState}>
        <Ring {...sides}>
          {number ?? (side !== null && <span className="score-value one-side">{wholeScore(side)}</span>)}
        </Ring>
        {number && <MadeUp />}
      </span>
    );
  }
  return (
    <span className="score score-line" data-state={scoreState}>
      <Ring {...sides} />
      {number ?? (
        <span className="score-missing">
          {side === null ? missing : <span className="one-side">{`${critics === null ? "Players" : "Critics"} ${wholeScore(side)}`}</span>}
        </span>
      )}
      {(number || side !== null) && <MadeUp />}
    </span>
  );
}

/** What each side says, in words. Where one is missing, that it is. */
export function Sides({ game }: { game: Scored }) {
  if (game.critics !== null && game.players !== null) {
    return (
      <span className="sides-line">
        <span className="critics">Critics {wholeScore(game.critics)}</span>{" "}
        <span className="players">Players {wholeScore(game.players)}</span>
      </span>
    );
  }
  const missing = missingScoreText(game.scoreState);
  return missing && <span className="sides-line">{missing}</span>;
}
