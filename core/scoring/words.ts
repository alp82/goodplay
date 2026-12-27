import { both } from "../language.ts";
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
      return both("Only critics so far", "Bisher nur Presse");
    case "players-only":
      return both("Only players so far", "Bisher nur Spieler");
    case "too-few-votes":
      return both("Too few votes", "Kaum Stimmen");
    case "none":
      return both("No score yet", "Keine Wertung");
  }
}

/** The same for one side alone. A game can have many votes from players and none from critics. */
export function missingSideText(game: { criticVotes?: number; playerVotes?: number }, side: "critics" | "players"): string {
  const votes = side === "critics" ? game.criticVotes : game.playerVotes;
  return MISSING[side](!!votes);
}

const MISSING = both({
  critics: (hasSome: boolean) => (hasSome ? "Too few critics" : "No critics yet"),
  players: (hasSome: boolean) => (hasSome ? "Too few players" : "No players yet"),
}, {
  critics: (hasSome) => (hasSome ? "Kaum Presse" : "Keine Presse"),
  players: (hasSome) => (hasSome ? "Kaum Spieler" : "Keine Spieler"),
});
