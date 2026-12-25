import type { ReactNode } from "react";
import { type Side, SIDES } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { missingScoreText, missingSideText, wholeScore } from "../../core/scoring/words.ts";
import { useMadeUp } from "./made-up.ts";

type Scored = Pick<GameCard, "scoreState" | "combined" | "critics" | "players">;
type ScoredCard = Scored & Partial<Pick<GameCard, "criticVotes" | "playerVotes">>;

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
/** Half a ring beside "Players 85" would look like 50 of 100. So a side that stands alone has all of it, from the top around. */
const WHOLE = "M50 8A42 42 0 0 1 50 92A42 42 0 0 1 50 8";

interface RingProps {
  critics: number | null;
  players: number | null;
  /** The side that counts. Its half is thick, and the other one steps back. */
  side?: Side;
  children?: ReactNode;
}

/** The score as a picture. It adds nothing to the words, so it is hidden from screen readers. */
export function Ring({ critics, players, side: chosen = "both", children }: RingProps) {
  const isAlone = critics === null || players === null;
  const side = (name: keyof typeof HALVES, score: number | null) => {
    // What only the other side says is no answer for the one that counts.
    if (score === null || (isAlone && chosen !== "both" && chosen !== name)) return null;
    const [start, full] = isAlone ? [0, 100] : [START, FULL];
    return (
      <path
        className={name}
        d={isAlone ? WHOLE : HALVES[name]}
        pathLength={100}
        style={{ strokeDasharray: `${((score * full) / 100).toFixed(1)} 200`, strokeDashoffset: -start }}
      />
    );
  };
  return (
    <span className="ring" data-side={chosen === "both" ? undefined : chosen}>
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
 * A `line` has the number beside a small ring, a `ring` has it inside. Where
 * someone picked a side, the number is that side's.
 */
export function Score({ game, look = "line", side: chosen = "both" }: { game: ScoredCard; look?: "line" | "ring"; side?: Side }) {
  if (chosen !== "both") return <SideScore game={game} look={look} side={chosen} />;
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
        {(number || side !== null) && <MadeUp />}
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

/** What the chosen side says. The other half of the ring stays, so that a glance still compares them. */
function SideScore({ game, look, side }: { game: ScoredCard; look: "line" | "ring"; side: Exclude<Side, "both"> }) {
  const score = game[side];
  const ring = (children?: ReactNode) => (
    <Ring critics={game.critics} players={game.players} side={side}>
      {children}
    </Ring>
  );
  const number = score !== null && (
    <strong className={`score-value ${side}`}>
      <span className="visually-hidden">{SIDES[side]} </span>
      {wholeScore(score)}
    </strong>
  );
  return (
    <span className={`score score-${look}`} data-state={game.scoreState}>
      {ring(look === "ring" && number)}
      {look === "line" && (number || <span className="score-missing">{missingSideText(game, side)}</span>)}
      {number && <MadeUp />}
    </span>
  );
}

/** What each side says, in words. Where one is missing, that it is. */
export function Sides({ game, side = "both" }: { game: ScoredCard; side?: Side }) {
  if (side !== "both" && (game.critics === null || game.players === null)) {
    const other = side === "critics" ? "players" : "critics";
    return (
      <span className="sides-line">
        <span className={side}>{game[side] === null ? missingSideText(game, side) : `${SIDES[side]} ${wholeScore(game[side])}`}</span>
        {game[other] !== null && <span data-aside>{` ${SIDES[other]} ${wholeScore(game[other])}`}</span>}
      </span>
    );
  }
  if (game.critics !== null && game.players !== null) {
    return (
      <span className="sides-line">
        <span className="critics" data-aside={side === "players" || undefined}>Critics {wholeScore(game.critics)}</span>{" "}
        <span className="players" data-aside={side === "critics" || undefined}>Players {wholeScore(game.players)}</span>
      </span>
    );
  }
  const missing = missingScoreText(game.scoreState);
  return missing && <span className="sides-line">{missing}</span>;
}
