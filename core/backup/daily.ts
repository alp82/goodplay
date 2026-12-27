import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { keepSurvivors, leaveRoom } from "../accounts/backup.ts";
import { logLine } from "../log.ts";
import { type BackupKind, readLines } from "../db/backup.ts";
import type { Database, Queryable } from "../db/client.ts";
import { count, Doubt, tooMany } from "../doubt.ts";
import { type Part, PARTS, type Restored } from "./parts.ts";

const DAY = 24 * 60 * 60 * 1000;
/** The newest file of each of the last so many days, weeks and months that have one. */
const KEEP = { days: 7, weeks: 5, months: 12 };
/** Nobody deletes what can't be fetched again. A database that has much less of it than yesterday has lost it. */
const MOST_LOST = 0.05;
/** How the name of a backup ends that has far less in it than the one before. */
const DOUBTFUL = ".doubtful.jsonl.gz";
/** Review period for other parts. Accounts expire by their original date. */
const DOUBTFUL_DAYS = 30;
/** Only this doubt means that a replacement was read back in full. */
class VerifiedDrop extends Doubt {}

/** Every database has a folder of its own, so that a copy for a test never replaces a backup of the real one. */
export async function backupFolder(sql: Queryable, root: string): Promise<string> {
  const [row] = await sql<[{ name: string }]>`select current_database() as name`;
  return join(root, row.name);
}

/**
 * Writes a file for each part, reads it back and counts, and then throws away
 * the files that aren't needed anymore. When a file is broken or has far less
 * in it than the one before, it is dropped and all older ones stay. One that
 * only has less can be kept for somebody to look at, under a name of its own.
 * No later one is compared with it, so the doubt stays until a person ends it.
 */
export async function writeDailyBackup(
  sql: Database,
  folder: string,
  options: { now: Date; trust?: boolean; keepsDoubtful?: boolean; parts?: Part[]; log?: (line: string) => void },
): Promise<Record<string, number>> {
  const { parts = PARTS } = options;
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const counts: Record<string, number> = {};
  const problems: Error[] = [];
  for (const part of parts) {
    try {
      if (part.keepDays) await saveAccounts(sql, folder, part, options, counts);
      else Object.assign(counts, await writePart(sql, folder, part, options));
    } catch (error) {
      // The other parts are written all the same.
      problems.push(error as Error);
    }
  }
  // Reserve only after every part has had its turn. A shortage here cannot undo a verified backup.
  // Even the last live account can have an expired Steam snapshot to strip.
  if ((counts.account ?? 0) > 0) {
    try {
      await leaveRoom(folder, join(folder, `accounts-${stampOf(options.now)}.jsonl.gz`));
    } catch (error) {
      (options.log ?? logLine)(`Could not reserve space for account cleanup in ${folder} (${(error as NodeJS.ErrnoException).code ?? "write failed"}). Will retry on the next backup.`);
    }
  }
  if (problems.length > 0) throw problems.find((problem) => !(problem instanceof Doubt)) ?? problems[0];
  return counts;
}

const expired = (at: string, now: Date, part: Part) => now.getTime() - dateOf(at).getTime() >= (part.keepDays ?? Infinity) * DAY;

async function saveAccounts(sql: Database, folder: string, part: Part, options: Parameters<typeof writeDailyBackup>[2], counts: Record<string, number>) {
  const { now } = options;
  const old = (await readdir(folder)).flatMap((name) => {
    const at = /^accounts-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)(?:\.doubtful)?\.jsonl\.gz$/.exec(name)?.[1];
    return at && expired(at, now, part) ? [join(folder, name)] : [];
  });
  // Upkeep also runs before the first import during recovery.
  if ((await filesOf(folder, part)).length && !(await sql`select where exists(select from catalog) or exists(select from accounts)`).length) throw new Doubt("Restore accounts after importing the catalog, before backing up again.");
  // Scheduled runs, releases and any run retiring an old copy keep the review file.
  const keepsDoubtful = options.keepsDoubtful !== false || old.length > 0;
  let verified = false;
  try {
    Object.assign(counts, await writePart(sql, folder, part, { ...options, keepsDoubtful }));
    verified = true;
  } catch (error) {
    verified = keepsDoubtful && error instanceof VerifiedDrop;
    throw error;
  } finally {
    if (verified) {
      for (const path of old) await rm(path, { force: true });
    } else if (old.length) await keepSurvivors(sql, folder, old, part.kind);
  }
}

async function clearLeftovers(folder: string, part: Part) {
  for (const name of (await readdir(folder)).filter((file) => file.startsWith(`${part.name}-`) && file.endsWith(".unfinished"))) {
    // From a run that was killed. Only one upkeep at a time writes here.
    await rm(join(folder, name));
  }
}

/** Even doubtful files may be the only readable ones. Wait for a verified replacement. */
async function clearReviewed(folder: string, part: Part, now: Date) {
  for (const name of (await readdir(folder)).filter((file) => file.startsWith(`${part.name}-`) && file.endsWith(DOUBTFUL))) {
    if (!part.keepDays && now.getTime() - (await stat(join(folder, name))).mtimeMs > DOUBTFUL_DAYS * DAY) await rm(join(folder, name));
  }
}

async function writePart(sql: Database, folder: string, part: Part, { now, trust = false, keepsDoubtful = false, log = logLine }: Parameters<typeof writeDailyBackup>[2]): Promise<Record<string, number>> {
  const before = await filesOf(folder, part);
  await clearLeftovers(folder, part);
  const path = join(folder, `${part.name}-${now.toISOString().slice(0, 19).replaceAll(":", "-")}.jsonl.gz`);
  const names = await readdir(folder);
  if (names.includes(`${part.name}-${stampOf(now)}${DOUBTFUL}`)) throw new Error("A backup for this second exists already.");
  const written = await part.write(sql, path, now);
  try {
    const read = await countLines(path, part.kind);
    const wrong = Object.keys(written).filter((word) => (read[word] ?? 0) !== written[word]);
    if (wrong.length > 0) throw new Error(`${path} was read back with ${wrong.map((word) => `${read[word] ?? 0} instead of ${written[word]} lines of "${word}"`).join(" and ")}.`);
    const last = (await newestReadable(before, part, log))?.counts;
    for (const [word, now_] of Object.entries(written)) {
      const then = last?.[word] ?? 0;
      if (!trust && tooMany(then - now_, then, MOST_LOST)) {
        throw new VerifiedDrop(`The last backup of ${part.name} has ${count(then)} lines of "${word}", and the database only ${count(now_)}. The older backups stay.`);
      }
    }
  } catch (error) {
    if (keepsDoubtful && error instanceof VerifiedDrop) {
      const review = path.replace(/\.jsonl\.gz$/, DOUBTFUL);
      await rename(path, review);
    } else await rm(path);
    throw error;
  }
  const recordsDeletion = part.keepDays && names.some((name) => name.startsWith(`${part.name}-`) && name.endsWith(".jsonl.gz"));
  if (!recordsDeletion && Object.values(written).every((lines) => lines === 0)) await rm(path);
  else {
    await clearReviewed(folder, part, now);
    for (const name of outdated([...before.map((file) => file.at), stampOf(now)], now, part.keepDays)) await rm(join(folder, `${part.name}-${name}.jsonl.gz`));
  }
  return written;
}

interface BackupFile {
  path: string;
  name: string;
  /** The time in the name, such as "2026-12-23T03-00-00". */
  at: string;
}

/** The files of a part, the newest first. */
async function filesOf(folder: string, part: Part, problems?: string[]): Promise<BackupFile[]> {
  const pattern = new RegExp(`^${part.name}-(\\d{4}-\\d\\d-\\d\\dT\\d\\d-\\d\\d-\\d\\d)\\.jsonl\\.gz$`);
  const names = await readdir(folder);
  if (names.some((name) => name.startsWith(`${part.name}-`) && name.endsWith(DOUBTFUL))) problems?.push("Doubtful files require manual review.");
  return names
    .flatMap((name) => pattern.exec(name)?.slice(1).map((at) => ({ path: join(folder, name), name, at })) ?? [])
    .toSorted((a, b) => (a.at < b.at ? 1 : -1));
}

const stampOf = (date: Date) => date.toISOString().slice(0, 19).replaceAll(":", "-");
const dateOf = (stamp: string) => new Date(`${stamp.slice(0, 10)}T${stamp.slice(11).replaceAll("-", ":")}Z`);

/** Which backups are not needed anymore. It goes by the files that are there, so a pause of months costs none of the old ones. */
export function outdated(stamps: string[], now: Date, keepDays = Infinity): string[] {
  const newestFirst = stamps.toSorted().toReversed();
  const keep = new Set<string>();
  const keepNewest = (periods: number, periodOf: (stamp: string) => string) => {
    const newest = new Map<string, string>();
    for (const stamp of newestFirst) if (!newest.has(periodOf(stamp))) newest.set(periodOf(stamp), stamp);
    for (const stamp of [...newest.values()].slice(0, periods)) keep.add(stamp);
  };
  keepNewest(KEEP.days, (stamp) => stamp.slice(0, 10));
  // Weeks begin on Monday. The first of January 1970 was a Thursday.
  keepNewest(KEEP.weeks, (stamp) => String(Math.floor((dateOf(stamp).getTime() / DAY + 3) / 7)));
  keepNewest(KEEP.months, (stamp) => stamp.slice(0, 7));
  return newestFirst.filter((stamp) => !keep.has(stamp) || now.getTime() - dateOf(stamp).getTime() > keepDays * DAY);
}

/** Reads a file to its end and counts its lines by the word that they begin with. */
async function countLines(path: string, kind: BackupKind): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for await (const { is } of readLines(path, kind)) counts[is] = (counts[is] ?? 0) + 1;
  return counts;
}

async function newestReadable(files: BackupFile[], part: Part, log: (message: string) => void) {
  for (const file of files) {
    try {
      return { file, counts: await countLines(file.path, part.kind) };
    } catch (error) {
      log((error as Error).message);
    }
  }
  return null;
}

export interface RestoredPart extends Restored {
  part: string;
  /** Null when there is no backup of it. */
  file: string | null;
}

/** Puts the newest backup of every part into a database that has a catalog. A file that is broken is passed over for an older one. */
export async function restoreDailyBackup(
  sql: Database,
  places: string | string[],
  options: { now: Date; log?: (message: string) => void; parts?: Part[] },
): Promise<RestoredPart[]> {
  const { now, log = () => {}, parts = PARTS } = options;
  const [catalog] = await sql<[{ games: boolean }]>`select exists (select from catalog) as games`;
  if (!catalog.games) throw new Error("There is no catalog yet, and a backup only knows its games by their numbers at IGDB. Import first: npm run import");
  const chosen = new Map<Part, BackupFile | undefined>();
  const failed: string[] = [];
  for (const part of parts) {
    const files: BackupFile[] = [];
    const problems: string[] = [];
    for (const folder of [places].flat()) {
      try {
        files.push(...await filesOf(folder, part, problems));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT" || typeof places === "string") problems.push((error as Error).message);
        log((error as Error).message);
      }
    }
    const eligible = files.filter(({ at }) => !expired(at, now, part));
    if (files.length > eligible.length) problems.push("Older files have expired.");
    const newest = await newestReadable(eligible.sort((a, b) => b.at.localeCompare(a.at)), part, log);
    if (!newest && (files.length || problems.length)) failed.push(`${part.name}: no readable backup. ${problems.join(" ")}`);
    chosen.set(part, newest?.file);
  }
  if (failed.length) throw new Error(`Cannot restore ${failed.join("\n")}`);
  const restored: RestoredPart[] = [];
  for (const [part, file] of chosen) {
    if (file) log(`Restoring ${part.name} from ${file.path}`);
    const result = file ? await part.restore(sql, file.path, now) : { added: 0, alreadyThere: 0, missing: 0 };
    restored.push({ part: part.name, file: file?.name ?? null, ...result });
  }
  return restored;
}
