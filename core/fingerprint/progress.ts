import type { Queryable } from "../db/client.ts";
import { type Costs, readCosts } from "./calls.ts";
import { readWarnings, type Warning } from "./care.ts";
import { readList } from "./lists.ts";
import { inHand, wanted } from "./work.ts";

const HOUR = 60 * 60_000;
/** Fewer say nothing about the speed. */
const ENOUGH_FOR_SPEED = 10;
const WORDS_SHOWN = 10;

export interface Progress {
  version: string;
  games: { wanted: number; done: number; inWork: number; refused: number; barelyKnown: number; forThirdWriter: number };
  answers: { wanted: number; given: number };
  /** The place of the least known game that has an answer, and how many games before it still wait for one. */
  rank: { reached: number; openBefore: number };
  /** What the calls of the unattended writers took. */
  costs: Costs;
  /** Answers in an hour, measured over the last hour. Null when too few came in. */
  perHour: number | null;
  /** When it would end at this speed. */
  endsAt: Date | null;
  writers: WriterProgress[];
  /** Writers whose answers look careless. */
  warnings: Warning[];
  /** Choices that writers named and the list lacks, the most frequent ones first. */
  leftOut: LeftOutWord[];
}

export interface LeftOutWord {
  address: string;
  word: string;
  games: number;
}

export interface WriterProgress {
  writer: string;
  answers: number;
  lastHour: number;
  inHand: number;
  refused: number;
  lastSeen: Date;
}

export async function readProgress(sql: Queryable, options: { version?: string; words?: number; now?: Date } = {}): Promise<Progress> {
  const now = options.now ?? new Date();
  const list = await readList(sql, options.version);
  const { version } = list;
  const [games] = await sql<{ wanted: number; done: number; in_work: number; refused: number; barely: number; third: number; answers_left: number; given: number }[]>`
    with answers as (
      select game_id, count(*) as given, bool_and(knows = 'barely') as barely
      from fingerprint_answers where version = ${version} group by game_id
    ), games as (
      select q.game_id, coalesce(a.given, 0) as given, ${wanted(sql)} as wanted, coalesce(a.barely, false) as barely,
        coalesce(f.disputed, false) as disputed
      from fingerprint_queue q
      left join answers a using (game_id)
      left join fingerprints f on f.version = q.version and f.game_id = q.game_id
      where q.version = ${version}
    )
    select count(*)::int as wanted, (count(*) filter (where given >= wanted))::int as done,
      (count(*) filter (where given < wanted and game_id in (select game_id from (${inHand(sql, version, now)}) h)))::int as in_work,
      (count(*) filter (where given < wanted and game_id in (
        select r.game_id from fingerprint_refusals r where r.version = ${version} and r.game_id is not null and not exists (
          select from fingerprint_answers a where a.version = r.version and a.game_id = r.game_id and a.writer = r.writer))))::int as refused,
      (count(*) filter (where given >= wanted and barely))::int as barely,
      (count(*) filter (where given = 2 and wanted = 3 and disputed))::int as third,
      coalesce(sum(greatest(wanted - given, 0)), 0)::int as answers_left,
      (select count(*)::int from fingerprint_answers where version = ${version}) as given
    from games`;
  const writers = await sql<WriterProgress[]>`
    select w.writer, coalesce(a.answers, 0) as answers, coalesce(a.recent, 0) as "lastHour", coalesce(h.games, 0) as "inHand",
      coalesce(r.refusals, 0) as refused, greatest(a.last, h.last, r.last) as "lastSeen"
    from (select writer from fingerprint_handouts where version = ${version}
      union select writer from fingerprint_answers where version = ${version}) w
    left join (select writer, count(*)::int as answers, max(written_at) as last,
      (count(*) filter (where written_at > ${new Date(now.getTime() - HOUR)}))::int as recent
      from fingerprint_answers where version = ${version} group by writer) a using (writer)
    left join (select writer, max(given_at) as last,
      (count(*) filter (where due_at > ${now} and not exists (
        select from fingerprint_answers x where x.version = o.version and x.game_id = o.game_id and x.writer = o.writer)))::int as games
      from fingerprint_handouts o where version = ${version} group by writer) h using (writer)
    left join (select writer, count(*)::int as refusals, max(refused_at) as last
      from fingerprint_refusals where version = ${version} or version is null group by writer) r using (writer)
    order by w.writer`;
  const perHour = await readSpeed(sql, version, now);
  const [rank] = await sql<{ reached: number; before: number }[]>`
    with queue as (
      select q.position, exists (select from fingerprint_answers a where a.version = q.version and a.game_id = q.game_id) as answered
      from fingerprint_queue q where q.version = ${version}
    ), reached as (select coalesce(max(position), 0) as position from queue where answered)
    select r.position as reached, (select count(*)::int from queue q where not answered and q.position < r.position) as before from reached r`;
  return {
    version,
    games: {
      wanted: games!.wanted, done: games!.done, inWork: games!.in_work, refused: games!.refused,
      barelyKnown: games!.barely, forThirdWriter: games!.third,
    },
    answers: { wanted: games!.given + games!.answers_left, given: games!.given },
    rank: { reached: rank!.reached, openBefore: rank!.before },
    costs: await readCosts(sql, version),
    perHour,
    endsAt: perHour && games!.answers_left > 0 ? new Date(now.getTime() + (games!.answers_left / perHour) * HOUR) : null,
    writers: [...writers],
    warnings: await readWarnings(sql, list),
    leftOut: [...await sql<LeftOutWord[]>`
      select o.address, w.word, count(distinct a.game_id)::int as games
      from fingerprint_answers a, jsonb_each(a.left_out) o(address, words), jsonb_array_elements_text(o.words) w(word)
      where a.version = ${version} and a.left_out <> '{}'
      group by o.address, w.word order by games desc, o.address, w.word limit ${options.words ?? WORDS_SHOWN}`],
  };
}

/** The speed of the last hour. In the first hour, the time since the first games were given out counts. */
async function readSpeed(sql: Queryable, version: string, now: Date): Promise<number | null> {
  const since = new Date(now.getTime() - HOUR);
  const [row] = await sql<{ answers: number; first: Date | null }[]>`
    select (select count(*)::int from fingerprint_answers where version = ${version} and written_at > ${since} and written_at <= ${now}) as answers,
      (select min(given_at) from fingerprint_handouts where version = ${version}) as first`;
  if (!row?.first || row.answers < ENOUGH_FOR_SPEED) return null;
  const hours = (now.getTime() - Math.max(since.getTime(), row.first.getTime())) / HOUR;
  return row.answers / Math.max(hours, 1 / 60);
}
