import { expect, test, vi } from "vitest";
import { sharedGame } from "../core/catalog/share.ts";
import { pictures } from "../app/pictures.server.ts";
import { planet } from "../app/planet.server.ts";
import { version } from "../app/share/address.server.ts";
import { pictureFor } from "../app/share/answer.server.ts";
import { prepare } from "../app/share/prepare.server.ts";

vi.mock("../app/database.server.ts", () => ({ sql: null }));
vi.mock("../app/word-planet.server.ts", () => ({ wordPlanet: {} }));
vi.mock("../app/pictures.server.ts", () => ({ pictures: { get: vi.fn<() => Promise<unknown>>() } }));
vi.mock("../app/planet.server.ts", () => ({
  planet: { shown: { file: "map", index: new Map() }, covers: vi.fn<() => Promise<Uint8Array>>(async () => new Uint8Array()) },
}));
vi.mock("../core/catalog/share.ts", () => ({
  sharedGame: vi.fn<() => Promise<unknown>>(),
  beside: async () => ({ games: [], own: new Set() }),
}));

const game = { id: 1, name: "Example", coverImageId: "cover", erotic: false };
const key = "game/1";
const request = () => new Request(`https://goodplay.example/share/${key}/${version(key, game)}.jpg`);

test("a veiled game never reaches the sheets or the picture client", async () => {
  const hidden = { ...game, erotic: true };
  vi.mocked(sharedGame).mockResolvedValueOnce(hidden);
  const made = await prepare({ page: { kind: "game", id: 1 }, key, stamp: version(key, hidden) }, new AbortController().signal);
  expect(made?.subject.around.every(({ is }) => is === "asleep")).toBe(true);
  expect(JSON.stringify(made)).not.toContain(game.name);
  expect(planet.covers).not.toHaveBeenCalled();
  expect(pictures.get).not.toHaveBeenCalled();
});

test("database failure and unreadable art both return the start picture, missing art gives a temporary drawing", async () => {
  vi.clearAllMocks();
  vi.mocked(sharedGame).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(game);
  vi.mocked(pictures.get).mockResolvedValueOnce({ is: "there", bytes: Buffer.from("broken") }).mockResolvedValue({ is: "later" });
  for (const type of ["image/png", "image/png", "image/jpeg"]) {
    const answer = await pictureFor(request());
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe(type);
    expect(answer.headers.get("cache-control")).toBe("public, max-age=10");
    expect((await answer.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    await new Promise((done) => setImmediate(done));
  }
  expect(sharedGame).toHaveBeenCalledTimes(3);
  expect(pictures.get).toHaveBeenCalledTimes(4);
});
