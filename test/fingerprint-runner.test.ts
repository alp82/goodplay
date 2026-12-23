import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { connect, withDatabase } from "../core/db/client.ts";
import { databaseUrl } from "../core/config.ts";
import { type CallRow, measureCosts } from "../core/fingerprint/calls.ts";
import { readReply } from "../core/fingerprint/claude.ts";
import { Gate } from "../core/fingerprint/gate.ts";
import { accountAt, readBands, type RunnerSettings, runWriters } from "../core/fingerprint/runner.ts";
import { readProgress } from "../core/fingerprint/progress.ts";
import { startList } from "../core/fingerprint/start.ts";
import { MADE_UP_DEFINITION } from "../made-up/fingerprints.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
const guard = connect(withDatabase(databaseUrl(), sql.options.database!), { max: 1 });
const folder = await mkdtemp(join(tmpdir(), "goodplay-runner-"));
beforeAll(() => importMadeUpCatalog(sql));
afterAll(async () => {
  await guard.end();
  await rm(folder, { recursive: true });
});

let first: string;
let second: string;
let round = 0;
beforeEach(async () => {
  await sql`truncate fingerprint_lists, fingerprint_refusals restart identity cascade`;
  now = new Date();
  round += 1;
  [first, second] = [join(folder, `first-${round}`), join(folder, `second-${round}`)];
  await Promise.all([mkdir(first), mkdir(second), writeFile(join(folder, "writer.md"), 'Answer with "version": "0.0.1-made-up".')]);
});

/** The clock of the runs. It stands still until a test moves it, so nothing depends on how fast the computer is. */
let now: Date;
const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const messages: string[] = [];
function writers(more: Partial<RunnerSettings> = {}, stop = new AbortController()) {
  messages.length = 0;
  const end = more.end ?? inMinutes(10);
  return runWriters(sql, {
    claude: join(import.meta.dirname, "../made-up/claude.mjs"), instructions: join(folder, "writer.md"), backups: join(folder, `backups-${round}`),
    accounts: [{ folder: first, from: new Date(0), until: end }], bands: readBands("low"), calls: 3, lastStart: end, end, retryMinutes: 5, ...more,
  }, { guard, signal: stop.signal, log: (message) => messages.push(message), clock: () => now, tick: 20 });
}
/** Long enough for every slot to look around a few times. */
const aFewTicks = () => new Promise((resolve) => setTimeout(resolve, 200));
/** Later calls than the first so many wait in the middle, until the account is let go. */
const hold = (account: string, after: number) => writeFile(join(account, "hold"), String(after));
const letGo = (account: string) => rm(join(account, "hold"));
const waitFor = (count: () => Promise<number>) => expect.poll(count, { timeout: 10_000, interval: 20 });
const start = (games: number, twice = 0) => startList(sql, MADE_UP_DEFINITION, { games, twice });
const callsOf = async (account: string) =>
  (await readFile(join(account, "calls.jsonl"), "utf8").catch(() => "")).split("\n").filter(Boolean)
    .map((line) => JSON.parse(line) as { game: number; model: string; effort: string; isCorrection: boolean; prompt: string; variables: string[] });
const answers = () => sql<{ writer: string; position: number }[]>`
  select a.writer, q.position from fingerprint_answers a join fingerprint_queue q using (version, game_id) order by q.position, a.writer`;
const inHands = async () => (await sql`select from fingerprint_handouts h where due_at > ${now} and not exists (
  select from fingerprint_answers a where a.game_id = h.game_id and a.writer = h.writer)`).length;

describe("a run", () => {
  test("judges every game in a call of its own, with the effort of its rank, and ends when nothing is left", async () => {
    await start(8);
    const summary = await writers({ bands: readBands("xhigh:3,low"), twice: 2 });
    expect(summary).toMatchObject({ stored: 10, corrected: 0, failed: 0 });
    const calls = await callsOf(first);
    expect(calls).toHaveLength(10);
    expect(new Set(calls.map((call) => call.model))).toEqual(new Set(["claude-opus-5-6"]));
    const written = await answers();
    expect(written.filter((answer) => answer.position <= 3).every((answer) => answer.writer.startsWith("xhigh-"))).toBe(true);
    expect(written.filter((answer) => answer.position > 3).every((answer) => answer.writer.startsWith("low-"))).toBe(true);
    expect(new Set(written.filter((answer) => answer.position === 1).map((answer) => answer.writer)).size).toBe(2);
    expect(await readdir(join(folder, `backups-${round}`))).not.toHaveLength(0);
    expect(messages.at(-1)).toContain("Nothing is left. 10 answers stored");
  });

  test("tells claude nothing about whoever started it", async () => {
    process.env.CLAUDE_CODE_MADE_UP = "1";
    await start(1);
    await writers();
    delete process.env.CLAUDE_CODE_MADE_UP;
    const [call] = await callsOf(first);
    expect(call!.variables).not.toContain("CLAUDE_CODE_MADE_UP");
    expect(call!.variables).not.toContain("DATABASE_URL");
  });

  test("hands a refused answer back once with the reasons, and gives the game up in the end", async () => {
    await start(4);
    await writeFile(join(first, "wrong"), "");
    const stubborn = (await sql<{ game_id: number }[]>`select game_id from fingerprint_queue where position = 1`)[0]!.game_id;
    await writeFile(join(first, "stubborn"), String(stubborn));
    const summary = await writers();
    expect(summary).toMatchObject({ stored: 3, corrected: 3 });
    const calls = await callsOf(first);
    const correction = calls.find((call) => call.isCorrection)!;
    expect(correction.prompt).toContain('"dragons":5');
    expect(correction.prompt).toMatch(/- .*creatures\.dragons/);
    // Four tries of two calls each, however many writers are at it.
    expect(calls.filter((call) => call.game === stubborn)).toHaveLength(8);
    expect(await inHands()).toBe(0);
  });

  test("a refused game comes up again when all others are done", async () => {
    await start(3);
    const [stubborn, ...others] = (await sql<{ game_id: number }[]>`select game_id from fingerprint_queue order by position`).map((row) => row.game_id);
    await writeFile(join(first, "stubborn"), String(stubborn));
    await writers({ calls: 1 });
    expect((await callsOf(first)).slice(0, 5).map((call) => call.game)).toEqual([stubborn, stubborn, ...others, stubborn]);
  });

  test("goes on with another effort, and asks for nothing again that has its answer", async () => {
    await start(6);
    await hold(first, 2);
    const stop = new AbortController();
    const run = writers({ bands: readBands("xhigh:5,low"), calls: 2 }, stop);
    await waitFor(async () => (await answers()).length).toBe(2);
    stop.abort();
    await run;
    await letGo(first);
    const before = await answers();
    expect((await writers({ bands: readBands("high"), calls: 2 })).stored).toBe(6 - before.length);
    const after = await answers();
    expect(after).toHaveLength(6);
    expect(after).toEqual(expect.arrayContaining(before));
    expect(after.filter((answer) => answer.writer.startsWith("high-"))).toHaveLength(6 - before.length);
    // Neither with the efforts the other way round, nor when the list is started again.
    await start(6);
    expect(await writers({ bands: readBands("low:3,xhigh") })).toMatchObject({ stored: 0, failed: 0 });
    expect(await answers()).toHaveLength(6);
  });

  test("notes what its calls took, for the choice of the effort", async () => {
    await start(5);
    await writeFile(join(first, "wrong"), "");
    await writers({ bands: readBands("xhigh:2,high") });
    const { rank, costs } = await readProgress(sql);
    expect(rank).toEqual({ reached: 5, openBefore: 0 });
    expect(costs.efforts.toSorted((a, b) => a.answers - b.answers)).toMatchObject([
      { effort: "xhigh", answers: 2, calls: 4, tokens: 200, latestTokens: 200, weekPoints: null }, { effort: "high", answers: 3, calls: 6, tokens: 200 },
    ]);
    expect(costs.account).toMatchObject({ number: 1, limits: { seven_day: 0.4 } });
  });

  test("spends no second call on an invented choice", async () => {
    await start(3);
    await writeFile(join(first, "invents"), "");
    expect(await writers()).toMatchObject({ stored: 3, corrected: 0 });
    expect(await callsOf(first)).toHaveLength(3);
    expect(messages.some((message) => message.endsWith(`Left out: weather.seasons has no choice "monsoon".`))).toBe(true);
  });

  test("never keeps an answer that another model took part in", async () => {
    await start(2);
    await writeFile(join(first, "haiku"), "");
    const stop = new AbortController();
    const run = writers({}, stop);
    await expect.poll(() => messages.some((message) => message.includes("Only claude-opus-5-6 may answer")), { timeout: 10_000 }).toBe(true);
    stop.abort();
    expect(await run).toMatchObject({ stored: 0 });
    expect(await answers()).toHaveLength(0);
  });
});

describe("limits and times", () => {
  test("at the limit of the account one call finds out, and nobody else tries", async () => {
    await start(8);
    await writeFile(join(first, "limit"), "");
    const end = inMinutes(4);
    const run = writers({ retryMinutes: 5, lastStart: end, end });
    await expect.poll(() => messages.some((message) => message.includes("the account is at its limit")), { timeout: 10_000 }).toBe(true);
    now = inMinutes(3);
    await aFewTicks();
    now = end;
    expect(await run).toMatchObject({ stored: 0, failed: 0 });
    expect(await callsOf(first)).toHaveLength(1);
    expect(messages.some((message) => message.includes("the account is at its limit (You've hit your weekly limit"))).toBe(true);
    expect(await inHands()).toBe(0);
  });

  test("the second account takes over, also from one at its limit, and calls that are still open are stopped", async () => {
    await start(6);
    await hold(first, 0);
    const [change, until, end] = [inMinutes(1), inMinutes(2), inMinutes(5)];
    const run = writers({ end, accounts: [{ folder: first, from: new Date(0), until }, { folder: second, from: change, until: end }] });
    await waitFor(async () => (await callsOf(first)).length).toBe(1);
    now = change;
    await waitFor(async () => (await callsOf(second)).length).toBeGreaterThan(0);
    now = until;
    expect(await run).toMatchObject({ stored: 6, stopped: 1, failed: 0 });
    expect(await callsOf(first)).toHaveLength(1);
    expect(await callsOf(second)).toHaveLength(6);
  });

  test("the second account pauses when most of its week is used: open calls finish, and new ones start at the given time", async () => {
    await start(8);
    await hold(second, 1);
    const [end, until] = [inMinutes(5), inMinutes(4)];
    const run = writers({ end, accounts: [{ folder: first, from: new Date(0), until: new Date(1) }, { folder: second, from: new Date(1), until: end, pause: { at: 85, until } }] });
    // The first call goes alone. Once the others are on their way, the share is reached.
    await waitFor(async () => (await callsOf(second)).length).toBe(4);
    await writeFile(join(second, "week"), "0.85");
    await letGo(second);
    await waitFor(async () => (await answers()).length).toBe(4);
    await waitFor(inHands).toBe(0);
    now = inMinutes(3);
    await aFewTicks();
    expect(await callsOf(second)).toHaveLength(4);
    expect(messages.filter((message) => message.includes("85% of the week. No new calls until"))).toHaveLength(1);
    now = until;
    expect(await run).toMatchObject({ stored: 8, failed: 0, stopped: 0 });
    expect(messages.at(-1)).toContain("Nothing is left.");
  });

  test("nobody pauses on the first account, below the share, or when the share can't be read", async () => {
    const pause = { at: 85, until: inMinutes(4) };
    const end = inMinutes(5);
    for (const [week, accounts] of [
      ["0.99", [{ folder: first, from: new Date(0), until: end }, { folder: second, from: inMinutes(4), until: end, pause }]],
      ["0.84", [{ folder: first, from: new Date(0), until: end, pause }]],
      ["hidden", [{ folder: first, from: new Date(0), until: end, pause }]],
    ] satisfies [string, RunnerSettings["accounts"]][]) {
      await sql`truncate fingerprint_lists cascade`;
      await start(4);
      await writeFile(join(first, "week"), week);
      expect(await writers({ end, accounts })).toMatchObject({ stored: 4 });
    }
  });

  test("nothing starts after the last start, and what still runs at the end is stopped", async () => {
    await start(6);
    await hold(first, 1);
    const [lastStart, end] = [inMinutes(1), inMinutes(2)];
    const run = writers({ lastStart, end });
    // The first one goes alone, and then three are on their way.
    await waitFor(async () => (await callsOf(first)).length).toBe(4);
    now = lastStart;
    await aFewTicks();
    now = end;
    expect(await run).toMatchObject({ stored: 1, stopped: 3 });
    expect(await inHands()).toBe(0);
    expect(messages.at(-1)).toContain("The time is over.");
    expect(await writers({ lastStart: inMinutes(-2), end: inMinutes(-1) })).toMatchObject({ stored: 0, stopped: 0 });
    expect(await callsOf(first)).toHaveLength(4);
  });

  test("stopped by hand, it gives the games back, and the next run goes on", async () => {
    await start(6);
    await hold(first, 1);
    const stop = new AbortController();
    const run = writers({}, stop);
    await waitFor(async () => (await callsOf(first)).length).toBe(4);
    stop.abort();
    expect(await run).toMatchObject({ stored: 1, stopped: 3 });
    expect(await inHands()).toBe(0);
    await letGo(first);
    expect((await writers()).stored).toBe(5);
  });
});

test("it refuses to start twice, or with instructions for another list", async () => {
  await start(3);
  await hold(first, 0);
  const run = writers();
  await waitFor(async () => (await callsOf(first)).length).toBe(1);
  const other = connect(withDatabase(databaseUrl(), sql.options.database!), { max: 1 });
  const settings: RunnerSettings = {
    claude: "/bin/false", instructions: join(folder, "writer.md"), accounts: [], bands: readBands("low"), calls: 1, lastStart: inMinutes(1), end: inMinutes(1), backups: join(folder, "none"), retryMinutes: 5,
  };
  const surroundings = { guard: other, signal: new AbortController().signal, log: () => {} };
  await expect(runWriters(sql, settings, surroundings)).rejects.toThrow("already running");
  await writeFile(join(folder, "old.md"), '"version": "0.0.0"');
  await expect(runWriters(sql, { ...settings, instructions: join(folder, "old.md") }, surroundings)).rejects.toThrow("not for version 0.0.1-made-up");
  await other.end();
  await letGo(first);
  expect(await run).toMatchObject({ stored: 3 });
});

describe("its parts", () => {
  test("the effort by rank", () => {
    expect(readBands("low")).toEqual([{ effort: "low", from: 1, to: null }]);
    expect(readBands("xhigh:5000,low")).toEqual([{ effort: "xhigh", from: 1, to: 5000 }, { effort: "low", from: 5001, to: null }]);
    expect(readBands("xhigh:5000,high")[1]).toEqual({ effort: "high", from: 5001, to: null });
    expect(readBands("medium")).toEqual([{ effort: "medium", from: 1, to: null }]);
    expect(readBands("high:5000,medium:9000,low").map(({ effort, to }) => [effort, to])).toEqual([["high", 5000], ["medium", 9000], ["low", null]]);
    for (const wrong of ["", "middle", "high1", "xhigh,low", "xhigh:0,low", "xhigh:500,low:100"]) expect(() => readBands(wrong)).toThrow("is not an effort");
  });

  test("the account by the time", () => {
    const at = (time: string) => new Date(`2026-12-23T${time}`);
    const [old, next] = [{ folder: "a", from: new Date(0), until: at("02:55") }, { folder: "b", from: at("02:48"), until: at("20:45") }];
    expect(["01:00", "02:47:59", "02:48", "02:54", "20:44:59", "20:45"].map((time) => accountAt([old, next], at(time))?.folder)).toEqual(["a", "a", "b", "b", "b", undefined]);
  });

  test("the gate lets one call go first, and all others after it has worked", () => {
    const at = (seconds: number) => new Date(seconds * 1000);
    const gate = new Gate(300_000);
    const one = gate.enter(at(0))!;
    expect([one.first, gate.enter(at(0))]).toEqual([true, null]);
    gate.worked(one);
    const [two, three] = [gate.enter(at(1))!, gate.enter(at(1))!];
    expect(gate.limited(two, at(10))).toEqual(at(310));
    // The others of that moment don't make it longer, and one that still works doesn't end it.
    expect(gate.limited(three, at(20))).toEqual(at(310));
    gate.worked({ first: false });
    expect(gate.enter(at(309))).toBeNull();
    const again = gate.enter(at(310))!;
    expect(gate.limited(again, at(311), at(5000))).toEqual(at(5000));
    gate.worked(gate.enter(at(5000))!);
    // A pause is longer than any break, and only the first to ask for it is told.
    const [open, late] = [gate.enter(at(5500))!, gate.enter(at(5500))!];
    expect([gate.pause(open, at(5900)), gate.pause(late, at(5900))]).toEqual([true, false]);
    gate.limited({ first: false }, at(5600));
    expect(gate.enter(at(5899))).toBeNull();
    gate.worked(gate.enter(at(5900))!);
    // A few failures between calls that work stop nobody. Many in a row do.
    const failures = Array.from({ length: 5 }, () => gate.failed({ first: false }, at(6000)));
    expect(failures).toEqual([null, null, null, null, at(6150)]);
  });

  test("the cost of a game, with its corrections and as a share of the week", () => {
    const call = (effort: string, tokens: number | null, week: number | null, more: Partial<CallRow> = {}): CallRow =>
      ({ effort, tokens, outcome: "stored", seconds: 60, account: 1, limits: week === null ? null : { seven_day: week, five_hour: 0.1 }, at: new Date(0), ...more });
    const calls = [
      call("xhigh", 8000, 0.5), call("xhigh", 7000, 0.52), call("xhigh", 1000, 0.52, { outcome: "refused" }), call("xhigh", null, null, { outcome: "limit", seconds: 1 }),
      // An older reading that comes late, the other account, and a new week.
      call("high", 4000, 0.51), call("high", 4000, 0.1, { account: 2 }), call("high", 4000, 0.12, { account: 2 }), call("high", 4000, 0.01, { account: 2 }),
    ];
    const { efforts, account } = measureCosts(calls);
    // 4 points for the 20,000 tokens after the first call of each account.
    expect(efforts).toEqual([
      { effort: "xhigh", answers: 2, calls: 4, tokens: 8000, latestTokens: 8000, seconds: 60, weekPoints: expect.closeTo(1600, 5) },
      { effort: "high", answers: 4, calls: 4, tokens: 4000, latestTokens: 4000, seconds: 60, weekPoints: expect.closeTo(800, 5) },
    ]);
    expect(account).toEqual({ number: 2, limits: { seven_day: 0.01, five_hour: 0.1 }, at: new Date(0) });
    expect(measureCosts(calls.slice(0, 2)).efforts[0]!.weekPoints).toBeNull();
    expect(measureCosts([])).toEqual({ efforts: [], account: null });
  });

  const line = (event: unknown) => JSON.stringify(event);
  const result = (more: object) => line({ type: "result", is_error: false, result: "{}", modelUsage: { "claude-opus-5-6": {} }, ...more });
  test.each<[string, string, object]>([
    ["an answer", result({ usage: { output_tokens: 7 } }), { kind: "answer", text: "{}", usage: { written: 7 } }],
    ["the limit", result({ is_error: true, result: "You've hit your 5-hour limit · resets 12am (Europe/Berlin)" }), { kind: "limit" }],
    ["the limit without an error", result({ result: "You've hit your weekly limit · resets Dec 23, 3am" }), { kind: "limit" }],
    ["a limit that only shows in its number", result({ is_error: true, api_error_status: 429, result: "" }), { kind: "limit" }],
    ["an answer about a limit", result({ result: '{"note": "usage limit"}' }), { kind: "answer" }],
    ["an error of the service", result({ is_error: true, result: "API Error: Server error mid-response." }), { kind: "failed", message: "API Error: Server error mid-response." }],
    ["nothing", "", { kind: "failed", message: "claude ended with 1" }],
    ["an answer without a model", result({ modelUsage: {} }), { kind: "failed" }],
    ["paid extra usage", `${line({ type: "rate_limit_event", rate_limit_info: { isUsingOverage: true, resetsAt: 1000 } })}\n${result({})}`, { kind: "answer", limits: { used: {}, paidExtra: true, resetsAt: new Date(1_000_000) } }],
  ])("reads %s", (_, output, expected) => {
    expect(readReply(output, "claude ended with 1")).toMatchObject(expected);
  });
});
