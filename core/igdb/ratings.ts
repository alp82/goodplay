import { MAX_VOTES } from "../scoring/observations.ts";
import { type Audience, SOURCES } from "../sources.ts";
import type { IgdbGame } from "./shapes.ts";

/** No votes means no rating, even when IGDB still sends a value. Only a clear absence ends an old rating. */
export function ratingOf(game: IgdbGame, audience: Audience) {
  const rawValue = audience === "critics" ? game.aggregated_rating : game.rating;
  const voteCount = audience === "critics" ? game.aggregated_rating_count : game.rating_count;
  if (voteCount === 0 || (voteCount === undefined && rawValue === undefined)) return null;
  if (voteCount === undefined || !Number.isInteger(voteCount) || voteCount < 0 || voteCount > MAX_VOTES) return "inconsistent";
  if (rawValue === undefined || !Number.isFinite(rawValue) || rawValue < 0 || rawValue > SOURCES.igdb.votes.scale) return "inconsistent";
  return { rawValue, voteCount };
}
