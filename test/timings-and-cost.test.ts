import { afterEach, describe, expect, test, vi } from "vitest";
import { describeAiCost, formatAiCost, noteCall, readDailyAiCost } from "../core/fingerprint/calls.ts";
import { formatStructured, logLine } from "../core/log.ts";
import { madeUpDatabase } from "./support/database.ts";

afterEach(() => vi.unstubAllEnvs());

describe("structured logs for routes and upkeep", () => {
  test("formats valid OpenObserve-ready JSON with human-readable msg, project, part, release and rid", () => {
    vi.stubEnv("SOURCE_COMMIT", "abcdef123456");
    const line = formatStructured(
      { part: "site", rid: "req-112233445566", method: "GET", path: "/games", status: 200, ms: 18, msg: "GET /games 200 18 ms req-112233445566" },
      new Date("2027-01-02T16:30:00.000Z"),
    );
    expect(JSON.parse(line)).toEqual({
      t: "2027-01-02T16:30:00.000Z",
      project: "goodplay",
      release: "abcdef1",
      part: "site",
      rid: "req-112233445566",
      method: "GET",
      path: "/games",
      status: 200,
      ms: 18,
      msg: "GET /games 200 18 ms req-112233445566",
    });

    const upkeepLine = formatStructured(
      { part: "upkeep", step: "steam", state: "done", ms: 4200, counts: { games: 100 }, msg: "Steam: done after 4 s, 100 games" },
      new Date("2027-01-02T16:31:00.000Z"),
    );
    expect(JSON.parse(upkeepLine)).toMatchObject({ project: "goodplay", part: "upkeep", step: "steam", state: "done", ms: 4200, counts: { games: 100 } });
  });

  test("a line for programs stands in the log without anything in front, and any other with its time", () => {
    const said: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((line: string) => void said.push(line));
    logLine(formatStructured({ part: "site", msg: "x" }));
    logLine("GoodPlay is there");
    spy.mockRestore();
    expect(JSON.parse(said[0]!)).toMatchObject({ project: "goodplay", msg: "x" });
    expect(said[1]).toMatch(/^\d{4}-\S+Z GoodPlay is there$/);
  });
});

describe("daily AI cost from fingerprint_calls", () => {
  test("aggregates cost per day, model and kind, formats a table and produces an upkeep status line", async () => {
    const sql = await madeUpDatabase();
    const [{ game_id: gameId }] = await sql<[{ game_id: number }]>`select id as game_id from games order by id limit 1`;
    await sql`insert into fingerprint_lists (version, definition, started_at) values ('v-cost-test', '{}', now()) on conflict do nothing`;
    const now = new Date("2027-01-02T12:00:00.000Z");
    await noteCall(sql, { version: "v-cost-test", game: gameId, effort: "medium", outcome: "stored", seconds: 14, tokens: 1200, account: 1, at: now });
    await noteCall(sql, { version: "v-cost-test", game: gameId, effort: "medium", outcome: "refused", seconds: 6, tokens: 400, account: 1, at: now });

    const rows = await readDailyAiCost(sql, { days: 7, now });
    const row = rows.find((r) => r.kind === "fingerprints:v-cost-test/medium");
    expect(row).toEqual({
      day: "2027-01-02",
      model: "claude-opus-5-6",
      kind: "fingerprints:v-cost-test/medium",
      calls: 2,
      stored: 1,
      tokens: 1600,
      seconds: 20,
    });
    const table = formatAiCost(rows);
    expect(table).toContain("2027-01-02");
    expect(table).toContain("claude-opus-5-6");
    expect(table).toContain("fingerprints:v-cost-test/medium");
    expect(table).toContain("1,600");

    const summary = await describeAiCost(sql, now);
    expect(summary).toContain("claude-opus-5-6");
    expect(summary).toContain("1,600");
  }, 60_000);
});
