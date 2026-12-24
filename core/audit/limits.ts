/**
 * What the audit counts, and how much of it is too much. Each limit stands a
 * little above what was counted in the real catalog on 23 December 2026, so an
 * import may bring some new gaps, but a rule that breaks something is seen.
 * After a mend, bring the limit down. docs/catalog-quality.md says more.
 *
 * What is above its limit can wait. Only above `broken` does somebody have to
 * act now. Those two count from fixed lists, so they don't grow with the catalog.
 */
export const LIMITS: Record<string, { says: string; most: number; broken?: number }> = {
  games: { says: "Famous games that are missing or wrong", most: 10, broken: 30 },
  searches: { says: "Searches that don't bring up their game", most: 10, broken: 30 },

  twice: { says: "The same game twice", most: 230 },
  package: { says: "Editions and add-ons listed as games", most: 340 },
  addon: { says: "Add-ons whose main game is unknown", most: 15 },
  "no-year": { says: "Games without a year", most: 83_000 },
  "known-no-year": { says: "Known games without a year", most: 600 },
  "no-cover": { says: "Games without a cover", most: 48_000 },
  "known-no-cover": { says: "Known games without a cover", most: 20 },
  "too-early": { says: "Games older than their platforms", most: 40 },
  "steam-twice": { says: "Steam pages that two games link to", most: 1450 },
  "few-votes": { says: "High scores from few votes", most: 25 },
  "early-score": { says: "Scores of games that aren't out", most: 10 },
  prominent: { says: "Prominent games we know little about", most: 20 },
  "steam-unconfirmed": { says: "Prominent through an unconfirmed Steam page", most: 20 },
  script: { says: "Names without a Latin letter", most: 10 },
  wikidata: { says: "Wikidata matches with another year and name", most: 680 },

  "wall-erotic": { says: "Erotic games on walls", most: 0 },
  "wall-cancelled": { says: "Cancelled games on walls", most: 0 },
  "wall-no-cover": { says: "Games without a cover on walls", most: 5 },
  "wall-twice": { says: "Two forms of one game on a wall", most: 110 },
  "wall-series": { says: "Four parts of a series in a row on a wall", most: 5 },
};
