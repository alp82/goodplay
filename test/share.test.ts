import { mkdtemp, rm, utimes, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { readAddress, sharedPicture, version } from "../app/share/address.server.ts";
import { Kept } from "../app/share/kept.server.ts";
import { Line } from "../app/share/line.server.ts";

const bytes = Buffer.from([255, 216, 1, 2, 255, 217]);
const made = { bytes, complete: true };
const missing = () => ({ get: async () => null, put: vi.fn<() => Promise<void>>(async () => {}) });
const next = () => new Promise((done) => setImmediate(done));

test("an address can only name a page we know, in one spelling", () => {
  for (const key of ["word/no-such-word", "word/calm/calm", "word/calm//", "word/calm/farming/twists", "group/unknown", "game/0", "game/01", "game/-1", "game/1234567890", "year/1920", "year/2101", "all/", "top/../all", "top/CALM", "you%00", "x".repeat(5000)]) {
    expect(readAddress(`/share/${key}/${version(key)}.jpg`)).toBeNull();
  }
  const path = sharedPicture(new URL("https://goodplay.example/feel/calm"), null)!.path;
  expect(readAddress(path)?.page.kind).toBe("word");
  for (const suffix of ["?q=1", "/more", ".jpg", "%20"]) expect(readAddress(path + suffix)).toBeNull();
  const old = readAddress(`/share/group/party-and-horror/${version("group/party-and-horror")}.jpg`)?.page;
  expect(old?.kind === "group" && old.land.name).toBe("Horror");
  expect(version("all", null, 0, "first")).not.toBe(version("all", null, 0, "next"));
  expect(version("all", null, 0)).not.toBe(version("all", null, 86_400_000));
});

test("one drawing for the same address, at most three behind it, then an immediate fallback", async () => {
  const line = new Line(missing());
  const gate = Promise.withResolvers<void>();
  const draw = vi.fn<() => Promise<typeof made>>(async () => { await gate.promise; return made; });
  const first = ["a", "a", "b", "c", "d"].map((path) => line.get(path, "one", draw));
  await next();
  expect(draw).toHaveBeenCalledTimes(1);
  expect(await line.get("e", "two", draw)).toBeNull();
  gate.resolve();
  expect(await Promise.all(first)).toEqual(Array(5).fill(made));
  expect(draw).toHaveBeenCalledTimes(4);
});

test("one network cannot keep drawing, even when nothing is kept", async () => {
  const line = new Line(missing());
  const draw = async () => made;
  for (let i = 0; i < 6; i++) expect(await line.get(String(i), "0", draw)).toBe(made);
  expect(await line.get("another", "0", draw)).toBeNull();
  for (let i = 6; i < 24; i++) {
    expect(await line.get(String(i), String(Math.floor(i / 6)), draw)).toBe(made);
  }
  expect(await line.get("last", "fresh", draw)).toBeNull();
});

test("the deadline includes waiting, stops the worker and keeps no answer", async () => {
  const disk = missing();
  const line = new Line(disk, 20);
  const draw = vi.fn<(signal: AbortSignal) => Promise<null>>((signal: AbortSignal) => new Promise<null>((done) => signal.addEventListener("abort", () => done(null))));
  const behind = vi.fn<() => Promise<typeof made>>(async () => made);
  const first = line.get("slow", "one", draw);
  const second = line.get("waiting", "two", behind);
  expect(await first).toBeNull();
  await second;
  expect(draw.mock.calls[0]![0].aborted).toBe(true);
  expect(disk.put).not.toHaveBeenCalledWith("slow", expect.anything());
});

test("a missing cover, a database failure or a worker error leaves room to try again", async () => {
  const disk = missing();
  const line = new Line(disk);
  for (const reason of ["database", "drawing"]) {
    expect(await line.get("same", "one", async () => { throw new Error(reason); })).toBeNull();
    await next();
  }
  expect(await line.get("same", "one", async () => ({ bytes, complete: false }))).toEqual({ bytes, complete: false });
  await next();
  expect(disk.put).not.toHaveBeenCalled();
  expect(await line.get("same", "one", async () => made)).toBe(made);
  await next();
  expect(disk.put).toHaveBeenCalledOnce();
});

test("a fresh server keeps the most recently read picture, and losing the folder only costs a redraw", async () => {
  const folder = await mkdtemp(join(tmpdir(), "shared-"));
  try {
    const disk = new Kept(folder, 14);
    await disk.put("a", bytes);
    const [file] = await readdir(folder);
    await disk.put("b", bytes);
    await utimes(join(folder, file!), new Date(0), new Date());
    const again = new Kept(folder, 14);
    await again.put("c", bytes);
    expect(await again.get("a")).toBeNull();
    expect(await again.get("b")).toEqual(bytes);
    expect(await again.get("c")).toEqual(bytes);
    await rm(folder, { recursive: true });
    expect(await again.get("b")).toBeNull();
    await again.put("b", bytes);
    expect(await again.get("b")).toEqual(bytes);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("a full disk still leaves a finished answer, and a hit needs no worker", async () => {
  const full = new Line({ get: async () => null, put: async () => { throw new Error("full"); } });
  expect(await full.get("a", "one", async () => made)).toBe(made);
  const kept = new Line({ get: async () => bytes, put: async () => {} });
  expect(await kept.get("a", "one", async () => { throw new Error("offline"); })).toEqual(made);
});

test("a stale or veiled subject cannot leak a title in the picture address or alt", () => {
  const game = { id: 1, name: "Surprise", erotic: true, coverImageId: "hidden" };
  const shared = sharedPicture(new URL("https://goodplay.example/game/1"), game);
  expect(shared?.alt).toContain("Veiled");
  expect(JSON.stringify(shared)).not.toMatch(/Surprise|hidden/);
  expect(sharedPicture(new URL("https://goodplay.example/feel/calm/farming/twists"), null)?.path).toContain("/word/twists/");
});

test("an interrupted write is never served after a restart", async () => {
  const folder = await mkdtemp(join(tmpdir(), "shared-"));
  try {
    const disk = new Kept(folder);
    await disk.put("a", bytes);
    const [file] = await readdir(folder);
    await writeFile(join(folder, ".writing-123"), bytes.subarray(0, 3));
    const again = new Kept(folder);
    expect(await again.get("a")).toEqual(bytes);
    expect(await again.get("b")).toBeNull();
    await writeFile(join(folder, file!), bytes.subarray(0, 3));
    expect(await again.get("a")).toBeNull();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
