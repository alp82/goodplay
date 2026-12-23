import type { ScoreState } from "./score.ts";

/** Scores are shown as whole numbers everywhere, rounded in this one place. */
export function wholeScore(score: number): number {
  return Math.round(score);
}

/** What stands where the score would be when there is none to show with confidence. */
export function missingScoreText(state: ScoreState | "none"): string | null {
  switch (state) {
    case "complete":
      return null;
    case "critics-only":
      return "Only critics so far";
    case "players-only":
      return "Only players so far";
    case "too-few-votes":
      return "Too few votes";
    case "none":
      return "No score yet";
  }
}

/** The same for one side alone. A game can have many votes from players and none from critics. */
export function missingSideText(game: { criticVotes?: number; playerVotes?: number }, side: "critics" | "players"): string {
  const votes = side === "critics" ? game.criticVotes : game.playerVotes;
  return `${votes ? "Too few" : "No"} ${side}${votes ? "" : " yet"}`;
}
