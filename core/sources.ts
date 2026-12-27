import { both } from "./language.ts";

/**
 * What there is to know about each source, in this one place. Whatever holds
 * for all of them reads it here: the score, how well a game is known, matches,
 * the credits on the pages, upkeep and the guards. What a single source can do
 * is in its own folder, core/<id>/. Pages read this too, so it loads nothing.
 */
export type Audience = "critics" | "players";

/** `npm run rebuild` applies a change of these to every game. */
export interface VoteRule {
  /** With fewer votes than this a source doesn't count. */
  minimumVotes: number;
  /** This many votes at the average are added to every game. More of them pull harder, and make the source count for less. */
  averageVotes: number;
  /** The average until enough games are known to measure it. */
  assumedAverage: number;
}

export interface SourceEntry {
  title: string;
  /** Where every page's credit leads. A link to a page there begins with it. */
  url: string;
  /** How its terms want to be named there, when that isn't the title. */
  creditedAs?: string;
  /** What its terms want to be said beside its numbers. */
  notice?: string;
  /**
   * IGDB's number for it in `external_game_sources`, when IGDB knows which game
   * has which id there. The number decides, because names change.
   */
  numberAtIgdb?: number;
  /** For one that lists all it has: when a larger share of what we know is missing in a list, the list is broken. */
  mostMissing?: number;
  /** For one whose ids are matched with games. Whether an id is a game is decided in every rebuild. */
  matches?: {
    /** What it calls one of them. */
    each: string;
    page: (id: string) => string;
    /** A rebuild that nobody watches changes nothing when a larger share of them would be gone. */
    mostLost: number;
  };
  /** For one that says how good a game is. */
  votes?: { [side in Audience]?: VoteRule } & {
    /** The best rating, or "share" for one that only counts which of its votes are positive. */
    scale: number | "share";
    /** So many of its votes make a game as well known as one vote on IGDB. Without it they say nothing about that. */
    perIgdbVote?: number;
    /** What it sells or lists is often just an edition, so the votes for one count for the main game too. */
    ofEditions?: true;
  };
}

/**
 * Of several lists of critics only the longest is heard, and of two that are as
 * long the one that stands first here.
 */
export const SOURCES = {
  igdb: {
    title: "IGDB",
    url: "https://www.igdb.com/",
    creditedAs: "IGDB.com",
    // It loses a few games a day to merges and cleaning.
    mostMissing: 0.01,
    votes: {
      scale: 100,
      critics: { minimumVotes: 3, averageVotes: 5, assumedAverage: 70 },
      players: { minimumVotes: 10, averageVotes: 20, assumedAverage: 70 },
    },
  },
  steam: {
    title: "Steam",
    url: "https://store.steampowered.com/",
    notice: both(
      "Steam review totals come from Valve's Steam Web API and are shown as they are, without any warranty. GoodPlay is not affiliated with or endorsed by Valve. Steam is a trademark of Valve Corporation.",
      "Die Zahlen der Steam-Rezensionen kommen aus der Steam Web API von Valve und stehen hier unverändert und ohne Gewähr. GoodPlay gehört nicht zu Valve und wird nicht von Valve unterstützt. Steam ist eine Marke der Valve Corporation.",
    ),
    numberAtIgdb: 1,
    matches: { each: "app", page: (id) => `https://store.steampowered.com/app/${id}/`, mostLost: 0.05 },
    votes: {
      scale: "share",
      // Among games with both, half have fewer than 70 reviews per vote and a quarter more than 190. The high end keeps console games in view.
      perIgdbVote: 200,
      ofEditions: true,
      /**
       * The average weighs 2,000 votes, because whoever buys a small game knew
       * that they would like it: a share of 98 % from 3,000 reviews is a rating of 75
       * by those who rate games on IGDB, and one from 300,000 reviews is 88. Measured
       * in December 2026: with 2,000 the Steam reviews of a game are closest to what
       * IGDB's players and critics say, closer than with 50, 500 or 5,000.
       */
      players: { minimumVotes: 10, averageVotes: 2000, assumedAverage: 78 },
    },
  },
  wikipedia: {
    title: "Wikipedia",
    url: "https://en.wikipedia.org/",
    // People take a table out of an article more often than an item off Wikidata.
    mostMissing: 0.05,
    votes: { scale: 100, critics: { minimumVotes: 3, averageVotes: 5, assumedAverage: 70 } },
  },
  wikidata: {
    title: "Wikidata",
    url: "https://www.wikidata.org/",
    mostMissing: 0.02,
    matches: { each: "item", page: (id) => `https://www.wikidata.org/wiki/${id}`, mostLost: 0.05 },
  },
} as const satisfies Record<string, SourceEntry>;

type Sources = typeof SOURCES;
/** The sources whose entry has this. */
type With<Part extends keyof SourceEntry> = { [Id in keyof Sources]: Sources[Id] extends Record<Part, unknown> ? Id : never }[keyof Sources];

/** Also the name of its folder in core/, and of its rows in the database. */
export type SourceId = keyof Sources;
/** One that says how good a game is. */
export type Source = With<"votes">;
/** One whose ids are matched with games. */
export type MatchedSource = With<"matches">;

export const sourceIds = Object.keys(SOURCES) as SourceId[];
/** Everything about a source that may or may not have each of its parts. */
export const entryOf = (id: SourceId): SourceEntry => SOURCES[id];

export const matchedSources = sourceIds.filter((id): id is MatchedSource => entryOf(id).matches !== undefined);
export const votingSources = sourceIds.filter((id): id is Source => entryOf(id).votes !== undefined);

/** What votes of one source and side are worth, or nothing when it doesn't speak for that side. */
export const ruleOf = ({ source, audience }: { source: Source; audience: Audience }): VoteRule | undefined => entryOf(source).votes?.[audience];
