import { posix } from "node:path";
import { exists, read } from "./files.ts";
import type { Finding } from "./lint.ts";
import { importsOf } from "./imports.ts";

/**
 * A part of core/ is entered through its doors, so that everything else in it
 * can change without anybody outside noticing. The door of a new part is its
 * index.ts. Older parts have none, because one index.ts for all would load the
 * whole part and make circles. Their doors are the files named here.
 */
const DOORS: Record<string, string[]> = {
  // `ways` also runs in the browser, and `backup` every day. Neither needs the library for signing in.
  accounts: ["index", "ways", "backup"],
  // The pages' whole way into the catalog, and what a name or an address is.
  catalog: ["share", "findable", "game", "known-words", "names", "overview", "filter", "query", "reader", "rebuild", "search", "releases", "spelling", "foldings", "same-game", "corrections", "ways", "charts", "said", "german-titles"],
  // The chooser runs in the browser. The writer and daily backup need Node.
  computer: ["index", "backup", "write"],
  db: ["client", "locks", "migrate", "backup"],
  // `query` also runs in the browser, which must not load the rest. `memory` has the fingerprints for whoever compares by themselves.
  feel: ["index", "query", "similar", "memory"],
  // `complete` runs in the browser, which must not load the rest.
  find: ["index", "complete"],
  fingerprint: ["claude", "answer", "backup", "calls", "definition", "hand-in", "lists", "progress", "runner", "settle", "start", "work", "games", "missing"],
  igdb: ["check", "client", "import", "scene", "shapes", "store", "terms"],
  matching: ["counts", "matches", "rebuild"],
  // The pages make addresses in the browser, which must not load the rest.
  pictures: ["index", "address"],
  // The browser works out the ground of the planet by itself. The site packs the covers, and nobody else needs that library.
  planet: ["index", "grid", "address", "sheets"],
  scoring: ["observations", "rebuild", "score", "words"],
  similarity: ["noise", "reason", "rebuild", "similar"],
  steam: ["calls", "client", "extras", "sync", "store", "library", "allowance"],
  // `changes` is what a browser and somebody's account say to each other. `players` and `blind-players` are the invented ones that `npm run taste` and the judged lists measure with.
  taste: ["ask", "blind-players", "changes", "imported", "match", "players", "proof", "strands", "taste", "verdicts", "wall"],
  // The browser reads the file by itself, and a thread works out the order with everything that this needs.
  "word-planet": ["index", "address", "ordering"],
  wikidata: ["awards", "client", "import", "links", "rebuild"],
};

/** "feel" for core/feel/words.ts, and null for everything outside of a part. */
const partOf = (file: string): string | null => /^core\/([^/]+)\//.exec(file)?.[1] ?? null;
const doorsOf = (part: string): string[] => DOORS[part] ?? ["index"];

/** Imports that climb in through a window. Tests may, because they look at the inside. */
export function findWindows(files: string[]): Finding[] {
  return files.filter((file) => !/^(test|verify)\//.test(file)).flatMap((from) =>
    (importsOf().get(from) ?? []).flatMap(({ file, line, isType }): Finding[] => {
      const part = partOf(file);
      if (isType || part === null || part === partOf(from) || doorsOf(part).includes(posix.basename(file, ".ts"))) return [];
      return [{ file: from, line, rule: "goodplay(doors)", message: `${file} is inside core/${part}. Use its doors: ${doorsOf(part).map((door) => `${door}.ts`).join(", ")}.` }];
    }),
  );
}

/** Doors that are gone, so that the list above stays true. */
export function lostDoors(): string[] {
  const listed = Object.entries(DOORS).flatMap(([part, doors]) => doors.map((door) => `core/${part}/${door}.ts`));
  return listed.filter((file) => !exists(file) || read(file) === "");
}
