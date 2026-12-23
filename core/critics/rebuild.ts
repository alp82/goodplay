import type { Transaction } from "../db/client.ts";
import { type Observation, recordObservations, type Subject } from "../scoring/observations.ts";
import { bySource, criticsOf, type GameReview, reviewsOf } from "./critics.ts";

/**
 * Turns what single critics said into one observation for each game: their
 * average, and how many they are. A magazine counts once, however many of its
 * people gave a score.
 */
export async function rebuildCritics(tx: Transaction, at: Date): Promise<void> {
  const reviews = await tx<GameReview[]>`${reviewsOf(tx, tx`true`)}`;
  const observations = [...Map.groupBy(reviews, (review) => `${review.gameId} ${review.item}`).values()].flatMap((own): Observation[] => {
    const critics = criticsOf(bySource(own));
    if (critics.length === 0) return [];
    const [{ gameId, item, title }] = own as [GameReview];
    const average = critics.reduce((sum, critic) => sum + critic.value, 0) / critics.length;
    return [{
      gameId, source: "wikipedia", audience: "critics", subject: item, measure: "rating",
      rawValue: Math.round(average * 100) / 100, scaleMax: 100, voteCount: critics.length,
      url: title === null ? `https://www.wikidata.org/wiki/${item}` : articleUrl(title),
    }];
  });
  // Also the ones from before, so that a game that lost its critics loses their score.
  const known = await tx<Subject[]>`
    select game_id as "gameId", subject from observations where source = 'wikipedia' and ended_at is null`;
  await recordObservations(tx, "wikipedia", [...known, ...observations], observations, at);
}

const articleUrl = (title: string) =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_")).replaceAll("%2F", "/").replaceAll("%3A", ":")}`;
