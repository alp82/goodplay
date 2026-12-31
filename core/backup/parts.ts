import { COMPUTER_BACKUP, restoreComputer, writeComputerBackup } from "../computer/backup.ts";
import { ACCOUNT_BACKUP, KEEP_BACKUPS, restoreAccounts, writeAccounts } from "../accounts/backup.ts";
import type { BackupKind } from "../db/backup.ts";
import type { Database } from "../db/client.ts";
import { restoreBackup, writeBackup } from "../fingerprint/backup.ts";
import { PLANET_BACKUP, restorePlanet, writePlanet } from "../planet/index.ts";
import { DECISION_BACKUP, restoreDecisions, writeDecisions } from "./decisions.ts";

/** Leave time for the next daily run and one failure. */
const CLEANUP_DAYS = 2;

/** Something that is written to a file of its own every day, because no source could send it again. */
export interface Part {
  /** The beginning of the file's name. */
  name: string;
  kind: BackupKind;
  /** Writes all of it to a file that isn't there yet. Returns how many lines of each kind that should be. */
  write(sql: Database, path: string, now: Date): Promise<Record<string, number>>;
  /** Adds what is missing in a database that has a catalog, and changes nothing that is there. */
  restore(sql: Database, path: string, now: Date): Promise<Restored>;
  /** For what somebody can ask us to forget: no file of it gets older than this. */
  keepDays?: number;
}

export interface Restored {
  added: number;
  alreadyThere: number;
  /** About games that this catalog doesn't have. */
  missing: number;
}

/**
 * Everything that can't be fetched or calculated again. Whatever joins them
 * needs an entry here and its tables in the list below.
 */
export const PARTS: Part[] = [
  {
    name: "fingerprints",
    kind: { kind: "goodplay-fingerprints", format: 1 },
    write: async (sql, path, now) => {
      const { lists, answers } = await writeBackup(sql, path, now);
      return { list: lists, answer: answers };
    },
    restore: async (sql, path, now) => {
      const { answers, alreadyThere, missing } = await restoreBackup(sql, path, now);
      return { added: answers, alreadyThere, missing: missing.length };
    },
  },
  { name: "decisions", kind: DECISION_BACKUP, write: writeDecisions, restore: restoreDecisions },
  {
    name: "accounts",
    kind: ACCOUNT_BACKUP,
    write: async (sql, path, now) => {
      const { accounts } = await writeAccounts(sql, path, now);
      return { account: accounts };
    },
    restore: async (sql, path) => {
      const { accounts, alreadyThere, missing } = await restoreAccounts(sql, path);
      return { added: accounts, alreadyThere, missing };
    },
    // Whoever has deleted their account is gone from every file by then.
    keepDays: KEEP_BACKUPS - CLEANUP_DAYS,
  },
  { name: "planet", kind: PLANET_BACKUP, write: writePlanet, restore: restorePlanet },
  { name: "computer", kind: COMPUTER_BACKUP, write: writeComputerBackup, restore: restoreComputer },
];

/** What is lost when a migration spoils it. The last one also has what the sources send. */
export const CANT_COME_AGAIN = () => [...TABLES.backup, "external_ids"];

/** Where the rows of every table come from after a database was lost. A test compares this with the real tables. */
export const TABLES = {
  /** Only exists for live public links. A restore leaves lists private until their owners publish again. */
  publication: ["account_list_places"],
  /** Only a backup has them. */
  backup: [
    "hidden_videos",
    "computer_needs",
    "fingerprint_lists", "fingerprint_queue", "fingerprint_handouts", "fingerprint_answers",
    "planet", "planet_regions", "planet_places",
    "accounts", "account_ways", "account_lists", "account_collections", "account_verdicts", "account_states", "account_leanings",
  ],
  /** The imports bring them. What a person decided in external_ids is in the backup too. */
  sources: [
    "game_videos",
    "catalog_origin", "terms", "games", "game_links", "alternative_names", "releases", "game_companies", "websites", "external_ids",
    "observations", "steam_checks", "steam_extras", "steam_store", "wikidata_items", "wikidata_names", "wikidata_links", "wikidata_lists", "wikidata_reviews", "wikidata_awards",
    "wikipedia_articles", "wikipedia_reviews", "wikipedia_lists",
  ],
  /** The rebuild calculates them. */
  rebuild: [
    "corrections", "foldings", "score_models", "game_scores", "catalog", "catalog_counts", "ways_to_play", "search_names", "search_words", "similar_games", "fingerprints",
    "fingerprint_families",
  ],
  /** Notes about work that was done. Nobody misses them. */
  notes: [
    "video_searches",
    "migrations", "imports", "import_progress", "import_findings", "steam_calls", "fingerprint_refusals", "fingerprint_calls",
    "upkeep_runs", "upkeep_steps", "audits",
  ],
  /** They live for minutes or weeks. Without them people sign in once more, and nobody is held to the tries that they have used up. */
  passing: ["account_batches", "account_clients", "account_grants", "account_requests", "account_sessions", "account_proofs", "account_tries"],
};
