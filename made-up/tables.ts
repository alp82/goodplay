import type { IgdbGame } from "../core/igdb/shapes.ts";

export type Row = { id: number } & Record<string, unknown>;

/** A game's lists that IGDB keeps in endpoints of their own. */
const PARTS = {
  alternative_names: "alternative_names",
  game_localizations: "game_localizations",
  involved_companies: "involved_companies",
  release_dates: "release_dates",
  external_games: "external_games",
  websites: "websites",
  artworks: "artworks",
  screenshots: "screenshots",
  multiplayer_modes: "multiplayer_modes",
  language_supports: "language_supports",
  age_ratings: "age_ratings",
  videos: "game_videos",
} as const;

/** Endpoints whose rows have no `updated_at` in IGDB's documentation. */
const WITHOUT_CHANGE_DATE = new Set([
  "alternative_names", "websites", "covers", "artworks", "screenshots", "platform_families", "multiplayer_modes", "age_ratings", "game_videos",
]);

/**
 * Made-up rows in the form IGDB keeps them: one table per endpoint, with games
 * referring to their covers, companies and dates by id.
 */
export class IgdbTables {
  readonly #tables = new Map<string, Map<number, Row>>();
  #now: number;
  #changes = 0;

  /** `now` is the change date, in Unix seconds, of rows that are written from here on. */
  constructor(now: number) {
    this.#now = now;
  }

  set now(seconds: number) {
    this.#now = seconds;
  }

  table(endpoint: string): Map<number, Row> {
    let table = this.#tables.get(endpoint);
    if (!table) this.#tables.set(endpoint, (table = new Map()));
    return table;
  }

  put(endpoint: string, row: Row): void {
    const dated = WITHOUT_CHANGE_DATE.has(endpoint) ? row : { ...row, updated_at: this.#now, checksum: `made-up-${(this.#changes += 1)}` };
    this.table(endpoint).set(row.id, dated);
  }

  /** Takes a game as an import would receive it and spreads it over the tables. */
  putGame(game: IgdbGame): void {
    const row: Row = { ...game };
    if (game.cover) {
      this.put("covers", { ...game.cover, game: game.id });
      row.cover = game.cover.id;
    }
    for (const [field, endpoint] of Object.entries(PARTS)) {
      const parts = game[field as keyof typeof PARTS];
      if (!parts) continue;
      for (const part of parts) this.put(endpoint, { ...part, game: game.id });
      row[field] = parts.map((part) => part.id);
    }
    this.put("games", row);
  }

  removeGame(id: number): void {
    this.table("games").delete(id);
  }
}
