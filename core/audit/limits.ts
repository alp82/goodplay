/**
 * What the audit counts, and how much of it is too much. Each limit stands a
 * little above what was counted in the real catalog on 23 December 2026, so an
 * import may bring some new gaps, but a rule that breaks something is seen.
 * After a mend, bring the limit down. docs/catalog-quality.md says more.
 */
export const LIMITS: Record<string, { says: string; most: number }> = {
  games: { says: "Famous games that are missing or wrong", most: 30 },
  searches: { says: "Searches that don't bring up their game", most: 20 },

  twice: { says: "The same game twice", most: 1400 },
  package: { says: "Editions and add-ons listed as games", most: 520 },
  addon: { says: "Add-ons whose main game is unknown", most: 20 },
  "no-year": { says: "Games without a year", most: 85_000 },
  "known-no-year": { says: "Known games without a year", most: 600 },
  "no-cover": { says: "Games without a cover", most: 48_000 },
  "known-no-cover": { says: "Known games without a cover", most: 20 },
  "too-early": { says: "Games older than their platforms", most: 45 },
  "steam-twice": { says: "Steam pages that two games link to", most: 1600 },
  "few-votes": { says: "High scores from few votes", most: 25 },
  "early-score": { says: "Scores of games that aren't out", most: 10 },
  prominent: { says: "Prominent games we know little about", most: 10 },
  "steam-alone": { says: "Games prominent through Steam alone", most: 70 },
  script: { says: "Names without a Latin letter", most: 10 },
  wikidata: { says: "Wikidata matches with another year and name", most: 700 },

  "wall-erotic": { says: "Erotic games on walls", most: 0 },
  "wall-cancelled": { says: "Cancelled games on walls", most: 0 },
  "wall-no-cover": { says: "Games without a cover on walls", most: 5 },
  "wall-twice": { says: "Two forms of one game on a wall", most: 100 },
  "wall-series": { says: "Four parts of a series in a row on a wall", most: 5 },
};
