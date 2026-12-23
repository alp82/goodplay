import type { Database, Transaction } from "../db/client.ts";
import { checkAnswer, describeLeftOut, type Entry, type Judgement, readEntries } from "./answer.ts";
import { isFields, show, type TraitList } from "./definition.ts";
import { readList, takeTurn } from "./lists.ts";
import { settleGames } from "./settle.ts";
import { KEEP_MINUTES } from "./work.ts";

export interface EntryResult {
  /** The game's number and name, or where the entry stands in the file when that isn't known. */
  subject: string;
  result: "stored" | "already there" | "refused";
  problems: string[];
  /** What was stored without. */
  leftOut: string[];
}

const LARGEST_ID = 2_147_483_647;

/**
 * Takes in a file of answers. Each game stands for itself: the good ones are
 * stored, and the others come back with everything that is wrong. An answer
 * that is there stays as it is, so the same file can be handed in again.
 */
export async function handIn(
  sql: Database,
  options: { writer: string; text: string; keepMinutes?: number; now?: Date },
): Promise<EntryResult[]> {
  const { writer } = options;
  const now = options.now ?? new Date();
  const dueAt = new Date(now.getTime() + (options.keepMinutes ?? KEEP_MINUTES) * 60_000);
  const entries = readEntries(options.text);
  return takeTurn(sql, async (tx) => {
    const lists = await readListsOf(tx, entries);
    const results: EntryResult[] = [];
    const stored: { version: string; gameId: number }[] = [];
    for (const entry of entries) results.push(await takeEntry(tx, entry, { writer, now, lists, stored }));
    for (const [version, taken] of Map.groupBy(stored, (one) => one.version)) {
      await settleGames(tx, lists.get(version)!, taken.map((one) => one.gameId));
    }
    // Whoever hands something in is alive, so the games still in hand stay there.
    await tx`update fingerprint_handouts set due_at = ${dueAt} where writer = ${writer} and due_at > ${now} and due_at < ${dueAt}`;
    return results;
  });
}

async function takeEntry(
  tx: Transaction,
  { value, place, problems: earlier }: Entry,
  { writer, now, lists, stored }: {
    writer: string; now: Date; lists: Map<string, TraitList>;
    /** Collects what was added. */
    stored: { version: string; gameId: number }[];
  },
): Promise<EntryResult> {
  let subject = place;
  let gameId: number | null = null;
  let version: string | null = null;
  const refuse = async (problems: string[]): Promise<EntryResult> => {
    await tx`
      insert into fingerprint_refusals (writer, version, game_id, reasons, refused_at)
      values (${writer}, ${version}, ${gameId}, ${problems.slice(0, 20)}, ${now})`;
    return { subject, result: "refused", problems, leftOut: [] };
  };

  if (!isFields(value)) return refuse(earlier.length > 0 ? earlier : [`An answer must be a JSON object. It is ${show(value)}.`]);
  const problems = [...earlier];
  const known = Number.isInteger(value.game) && (value.game as number) > 0 && (value.game as number) <= LARGEST_ID;
  const handouts = known
    ? await tx<{ name: string; versions: string[] }[]>`
        select g.name, array(select h.version from fingerprint_handouts h where h.game_id = g.id and h.writer = ${writer} order by h.given_at) as versions
        from games g where g.id = ${value.game as number}`
    : [];
  const [game] = handouts;
  if (!known) problems.push(`"game" must be the number of the game. It is ${show(value.game)}.`);
  else if (!game) problems.push(`There is no game ${String(value.game)}.`);
  else {
    subject = `${String(value.game)} ${game.name}`;
    // A mistyped number must not count as a refusal of somebody else's game.
    if (game.versions.length > 0) gameId = value.game as number;
  }

  const list = typeof value.version === "string" ? lists.get(value.version) : undefined;
  version = game?.versions.at(-1) ?? null;
  if (game && game.versions.length === 0) {
    problems.push("This game was never given to you. Check the number: each answer needs the one that stands before the game's name.");
  }
  if (list && (!version || game!.versions.includes(list.version))) version = list.version;
  else problems.push(`"version" must be ${version ?? "the version you were given games for"}. It is ${show(value.version)}.`);
  // Without a known version, the newest list still finds the other mistakes.
  const { judgement, problems: mistakes, leftOut } = checkAnswer(value, list ?? [...lists.values()][0]!);
  problems.push(...mistakes);
  if (problems.length > 0 || !judgement || !list || gameId === null) return refuse(problems);

  const { count: added } = await tx`
    insert into fingerprint_answers (version, game_id, writer, knows, traits, unknown, left_out, written_at)
    values (${list.version}, ${gameId}, ${writer}, ${judgement.knows}, ${tx.json(judgement.traits)}, ${judgement.unknown}, ${tx.json(leftOut)}, ${now})
    on conflict (version, game_id, writer) do nothing`;
  if (added > 0) {
    stored.push({ version: list.version, gameId });
    return { subject, result: "stored", problems: [], leftOut: describeLeftOut(leftOut) };
  }
  if (await isStored(tx, list.version, gameId, writer, judgement)) return { subject, result: "already there", problems: [], leftOut: [] };
  return refuse(["You already handed in a different answer for this game. The first one stays."]);
}

async function isStored(tx: Transaction, version: string, gameId: number, writer: string, judgement: Judgement): Promise<boolean> {
  const [same] = await tx`
    select from fingerprint_answers
    where version = ${version} and game_id = ${gameId} and writer = ${writer}
      and knows = ${judgement.knows} and traits = ${tx.json(judgement.traits)} and unknown = ${judgement.unknown}`;
  return same !== undefined;
}

/** The lists that the entries name, after the one that is being worked on. */
async function readListsOf(tx: Transaction, entries: Entry[]): Promise<Map<string, TraitList>> {
  const current = await readList(tx);
  const named = new Set(entries.flatMap(({ value }) => (isFields(value) && typeof value.version === "string" ? [value.version] : [])));
  const lists = new Map([[current.version, current]]);
  // Compared here, because a text from a file can hold characters that Postgres refuses.
  const stored = await tx<{ version: string }[]>`select version from fingerprint_lists`;
  for (const { version } of stored) if (named.has(version) && !lists.has(version)) lists.set(version, await readList(tx, version));
  return lists;
}
