import { readFileSync } from "node:fs";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import routes from "../app/routes.ts";
import { Book } from "../app/word-planet/book.ts";
import { GROUPS, groupPath, LOOK, PLACES, slugOf } from "../app/word-planet/groups.ts";
import { Hints, type Kind, type Way } from "../app/word-planet/hints.ts";
import { Levels } from "../app/word-planet/levels.ts";
import { Moments } from "../app/word-planet/moments.ts";
import { Merge } from "../app/word-planet/moons/merge.ts";
import { FORM } from "../app/word-planet/moons/shape.ts";
import { Secrets } from "../app/word-planet/secrets.ts";
import { isShut, see, seeAll, seenNow, seenOn } from "../app/word-planet/seen.ts";
import { isSpoiler } from "../app/word-planet/spoilers.ts";
import { LANDS, ROUND_OF_WORDS, type Word, wordAt, wordCalled } from "../app/word-planet/words.ts";
import { IN_TOWER, NONE, readWordFile, writeWordFile } from "../core/word-planet/address.ts";
import { inCommon } from "../core/word-planet/common.ts";
import { ABOUT, HAS, SOME } from "../core/word-planet/strength.ts";

const twice = (list: string[]) => list.filter((one, at) => list.indexOf(one) !== at);

describe("the words of the planet", () => {
  test("each is there once, and reads and is addressed like no other", () => {
    for (const key of ["address", "text", "slug"] as const) expect(twice(ROUND_OF_WORDS.map((word) => word[key])), key).toEqual([]);
    expect(ROUND_OF_WORDS.filter(({ slug }) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)).map(({ text }) => text)).toEqual([]);
    for (const word of ROUND_OF_WORDS) expect([wordCalled(word.slug), wordAt(word.address)]).toEqual([word, word]);
  });

  test("no word is called like an address below /feel that is something else", () => {
    const taken = routes.flatMap(({ path = "" }) => /^feel\/([a-z-]+)/.exec(path)?.[1] ?? []);
    expect(taken).toContain("suggest");
    expect([...taken, "words"].filter((name) => wordCalled(name))).toEqual([]);
  });

  test("a word has a text of its own, and never shows its address", () => {
    expect(ROUND_OF_WORDS.filter(({ text }) => /[._*=!;]/.test(text) || text !== text.trim()).map(({ address }) => address)).toEqual([]);
  });

  test("they fill the round without a gap, group after group, and each group has its own address", () => {
    expect(LANDS.map(({ name }) => name)).toEqual(GROUPS.flatMap(([, names]) => names));
    expect(twice(LANDS.map(({ name }) => groupPath(name)))).toEqual([]);
    expect(LANDS[0]!.from).toBe(0);
    expect(LANDS.at(-1)!.to).toBe(ROUND_OF_WORDS.length);
    expect(LANDS.slice(1).map(({ from }) => from)).toEqual(LANDS.slice(0, -1).map(({ to }) => to));
    expect(LANDS.filter(({ from, to }) => to <= from)).toEqual([]);
  });

  test("every spoiler is one of them", () => {
    const spoilers = ROUND_OF_WORDS.filter(({ address }) => isSpoiler(address));
    const listed = readFileSync("app/word-planet/spoilers.ts", "utf8").match(/"story\.[\w.]+"/g)!;
    expect(spoilers.length).toBe(listed.length);
  });

  test("every letter of them has been drawn", () => {
    const { faces } = JSON.parse(readFileSync("app/word-planet/letters.json", "utf8")) as { faces: { glyphs: Record<string, unknown> }[] };
    const all = [...ROUND_OF_WORDS.map(({ text }) => text), ...LANDS.map(({ name }) => name), ...PLACES.map((place) => LOOK[place].name)].join("").normalize("NFC");
    for (const { glyphs } of faces) expect([...new Set(all)].filter((letter) => letter !== " " && !(letter in glyphs)), "Run node app/word-planet/letters.mjs").toEqual([]);
  });

  test("an address is what people read, without signs", () => {
    expect(slugOf("“one more go”")).toBe("one-more-go");
    expect(slugOf("Party and horror")).toBe("party-and-horror");
  });
});

test("the file for the browser reads as it was written", () => {
  const best = new Uint16Array(2 * IN_TOWER).fill(NONE);
  best.set([1, 0], 0);
  best.set([2], IN_TOWER);
  const file = { places: Uint32Array.from([7, 70_000, 9]), colors: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]), counts: Uint16Array.from([240, 1]), best };
  expect(readWordFile(new Uint8Array(writeWordFile(file)).buffer)).toEqual(file);
});

test("on a map with other numbers only games that are known by their number in the catalog stay seen", () => {
  onTestFinished(() => seeAll(false));
  seenOn("one");
  see(["story.twists"], [3, "game 30"], true);
  see(["story.sad"], [4], true);
  seenOn("one");
  expect(isShut(seenNow(), ["story.sad"], [4])).toBe(false);
  seenOn("other");
  expect([isShut(seenNow(), ["story.sad"], [4]), isShut(seenNow(), ["story.twists"], [3]), isShut(seenNow(), ["story.twists"], [5, "game 30"])]).toEqual([true, true, false]);
});

describe("a wall that doesn't come", () => {
  /** One word with one game, whose wall is asked for in 60 pictures a second. */
  const open = (answer: () => Promise<[]>) => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const best = new Uint16Array(2 * IN_TOWER).fill(NONE);
    best.set([0], 0);
    let asked = 0;
    const book = new Book({ places: Uint32Array.from([7]), colors: Uint8Array.from([1, 2, 3]), counts: Uint16Array.from([1, 1]), best }, () => ((asked += 1), answer()));
    const draws = async (seconds: number, word = 0) => {
      const before = asked;
      for (let picture = 0; picture < seconds * 60; picture += 1) {
        book.wall([word]);
        await vi.advanceTimersByTimeAsync(1000 / 60);
      }
      return asked - before;
    };
    return { book, draws };
  };
  const refuses = () => Promise.reject(new Error("busy"));

  test("is asked for less and less often, however many pictures are drawn", async () => {
    const { draws } = open(refuses);
    // After 0, 1, 3, 7 and 15 seconds.
    expect(await draws(20)).toBe(5);
    expect(await draws(120)).toBeLessThanOrEqual(5);
  });

  test("comes at once for whoever turns to the word, or presses a cover, and to all when the network is back", async () => {
    const { book, draws } = open(refuses);
    await draws(20);
    expect(await draws(0.2)).toBe(0);
    book.turnedTo([1]);
    expect(await draws(0.2)).toBe(0);
    book.turnedTo([0]);
    expect(await draws(0.2)).toBe(1);
    // Whoever only points at covers waits, too.
    await book.name(0);
    expect(await draws(0.2)).toBe(0);
    book.tryAgain();
    expect(await draws(0.2)).toBe(1);
  });

  test("begins anew once it has come", async () => {
    let isBusy = true;
    const { book, draws } = open(() => (isBusy ? refuses() : Promise.resolve([])));
    await draws(5);
    isBusy = false;
    expect(await draws(10)).toBe(1);
    expect(book.wall([0])).toEqual([0]);
  });
});

describe("what words have in common", () => {
  /** Rows without a series of their own would push each other back. */
  const facts = (rows: number) => ({ fame: new Float32Array(rows), series: Uint32Array.from({ length: rows }, (_, row) => row) });

  test("a game needs all of them, and the weakest counts", () => {
    const rows = 40;
    const [one, two] = [new Uint8Array(rows).fill(120), new Uint8Array(rows).fill(120)];
    [one[3], two[3]] = [255, 0];
    [one[5], two[5]] = [255, 78];
    [one[8], two[8]] = [200, 200];
    const found = inCommon([one, two], facts(rows));
    expect(found).not.toContain(3);
    expect(found[0], "One that has both").toBe(8);
    expect(found.indexOf(5), "One that hardly has the second").toBeGreaterThan(0);
    expect(inCommon([two, one], facts(rows)), "In whichever order somebody names them").toEqual(found);
  });

  test("where hardly any has all of them, those come behind that have a little", () => {
    const [one, two] = [new Uint8Array(50).fill(SOME), new Uint8Array(50).fill(SOME)];
    [one[20], two[20]] = [HAS, HAS];
    one[21] = 0;
    const found = inCommon([one, two], facts(50));
    expect(found[0]).toBe(20);
    expect(found).toHaveLength(49);
  });

  test("a further game of a series waits behind others", () => {
    const line = new Uint8Array(60).fill(200);
    const { fame, series } = facts(60);
    fame.set([3, 2.9].map((much) => much * ABOUT), 0);
    series[1] = series[0]!;
    expect(inCommon([line, line], { fame, series }).indexOf(1)).toBeGreaterThan(40);
  });
});

describe("covers that give an ending away", () => {
  const [sad, clones, calm] = ["story.ending.sad", "story.motifs.clones", "feel.calm"].map((address) => wordAt(address)!) as [Word, Word, Word];

  test("are hidden until somebody lifts them, one by one or all", () => {
    const secrets = new Secrets((game) => [game]);
    const secret = secrets.of([sad]);
    expect(secrets.of([calm])).toBe(0);
    expect(secrets.isShut(secret, 1)).toBe(true);
    secrets.set(secret, 1, true);
    expect([1, 2].map((game) => secrets.isShut(secret, game))).toEqual([false, true]);
    const before = secrets.setAll(true);
    expect(before(secret, 1), "It was open already").toBe(true);
    expect(before(secret, 2)).toBe(false);
    expect(secrets.isAllSeen).toBe(true);
    expect(secrets.isShut(secret, 2)).toBe(false);
    secrets.set(secret, 2, false);
    expect([secrets.isShut(secret, 1), secrets.isShut(secret, 2), secrets.isAllSeen]).toEqual([false, true, false]);
    seeAll(false);
  });

  test("stay hidden under two such words until both are known", () => {
    const secrets = new Secrets((game) => [game]);
    const [one, both] = [secrets.of([sad]), secrets.of([sad, clones, calm])];
    secrets.set(one, 1, true);
    expect(secrets.isShut(both, 1)).toBe(true);
    secrets.set(secrets.of([clones]), 1, true);
    expect(secrets.isShut(both, 1)).toBe(false);
    expect(secrets.of([clones, sad]), "In whichever order").toBe(both);
    seeAll(false);
  });
});

describe("two moons", () => {
  const apart = 600;
  function meeting(calm = false, count = 60) {
    const felt: string[] = [];
    const merge = new Merge<string>({ count: () => count, calm, form: FORM, range: 1.15, tear: 1, felt: (what) => felt.push(what) });
    for (const [own, x] of [["a", 500], ["b", 500 + apart]] as const) {
      merge.add(own, { x, y: 200, size: 150, mass: 1 });
      merge.rest(own, { x, y: 200 }, 150);
    }
    const far = () => Math.hypot(merge.body("a")!.x - merge.body("b")!.x, merge.body("a")!.y - merge.body("b")!.y) / 150;
    /** How far apart they are in each of so many pictures. */
    const goes = (seconds: number) => Array.from({ length: seconds * 60 }, () => (merge.tick(1000 / 60), far()));
    return { merge, felt, goes, far };
  }

  test("fall into each other softly and come to rest within a second", () => {
    const { merge, felt, goes } = meeting();
    expect(merge.fall("a", "b")).toBe(true);
    for (let picture = 0; picture < 600 && felt.length === 0; picture += 1) merge.tick(1000 / 60);
    expect(felt).toEqual(["joined"]);
    const way = goes(4);
    const end = way.at(-1)!;
    const swings = way.map((far) => Math.abs(far - end));
    expect(Math.max(...swings.slice(6)), "It is soft").toBeGreaterThan(0.05);
    expect(swings.findLastIndex((off) => off > 0.015) / 60).toBeLessThan(1);
  });

  test("that have nothing in common stay two", () => {
    const { merge, felt, goes } = meeting(false, 0);
    expect(merge.fall("a", "b")).toBe(false);
    goes(2);
    expect(felt).toEqual([]);
  });

  test("come apart again, and then don't fall back by themselves", () => {
    const { merge, felt, goes, far } = meeting();
    merge.join(["a", "b"]);
    merge.part("b");
    goes(3);
    expect(felt).toEqual(["parted"]);
    expect(far()).toBeGreaterThan(2);
    expect(merge.groups).toEqual([]);
  });

  test("are one at once where nothing may move", () => {
    const { merge, goes } = meeting(true);
    merge.join(["a", "b"]);
    const [first, ...others] = goes(1);
    expect(new Set(others.map((far) => far.toFixed(3)))).toEqual(new Set([first!.toFixed(3)]));
  });
});

describe("the levels", () => {
  /** Asks at the times given, in milliseconds, and says where it comes to rest. */
  const rests = (from: number, by: 1 | -1, times: number[], { isPress, way }: { isPress: boolean; way: "push" | "step" }) => {
    const levels = new Levels(from, { stops: [0, 3, 5, 6, 8] });
    let before = -9999;
    for (let now = 0; now < 9000; now += 16) {
      if (times.includes(now)) {
        levels[way](by, { now, gap: now - before, isOn: false, isPress });
        before = now;
      }
      levels.tick(now, 16);
    }
    expect(levels.isMoving).toBe(false);
    return levels.to;
  };
  test.each(["push", "step"] as const)("every key is one of them, however soon it follows (%s)", (way) => {
    for (const gap of [16, 64, 160, 320, 480, 800, 1200]) {
      expect([rests(8, -1, [0, gap], { isPress: true, way }), rests(0, 1, [0, gap], { isPress: true, way }), rests(8, -1, [0, gap, 2 * gap], { isPress: true, way })], `${gap} ms`).toEqual([5, 5, 3]);
    }
    expect(rests(3, -1, [0, 160, 320], { isPress: true, way }), "It ends at the outside").toBe(0);
  });
  test("the other key right after leads back to where it began", () => {
    for (const way of ["push", "step"] as const) {
      for (const gap of [0, 16, 200, 700]) {
        const levels = new Levels(6, { stops: [0, 3, 5, 6, 8] });
        levels[way](1, { now: 0, gap: 9999, isOn: false, isPress: true });
        for (let now = 16; now <= gap; now += 16) levels.tick(now, 16);
        levels[way](-1, { now: gap, gap: 9999, isOn: false, isPress: true });
        for (let now = gap + 16; now < 6000; now += 16) levels.tick(now, 16);
        expect([levels.to, levels.isMoving], `${way}, ${gap} ms`).toEqual([6, false]);
      }
    }
  });
  test("a hand that swipes twice before it is halfway means the same one", () => {
    expect(rests(8, -1, [0, 160], { isPress: false, way: "step" })).toBe(6);
  });
});

test("whoever listens hears what happens, until they leave", () => {
  const moments = new Moments();
  const heard: string[] = [];
  const leave = moments.hear(({ what }) => void heard.push(what));
  expect(moments.isWatched).toBe(false);
  moments.tell({ what: "joined", at: { x: 1, y: 2 }, areas: ["mood", "story"] });
  leave();
  moments.tell({ what: "home", at: { x: 1, y: 2 }, areas: [] });
  expect(heard).toEqual(["joined"]);
});

describe("hints", () => {
  /** Nothing moves and nobody does anything for so many seconds. Gives what was shown. */
  function waits(hints: Hints, seconds: number, kinds: Kind[]): Kind[] {
    const shown: Kind[] = [];
    let last: Kind | null = null;
    for (let now = 0; now < seconds * 1000; now += 16) {
      hints.tick(now, 16, true, () => kinds.map((kind): Way => ({ kind, paths: [], color: [1, 1, 1], long: 200, move: () => {} })));
      if (hints.speaks && hints.speaks !== last) shown.push(hints.speaks);
      last = hints.speaks;
    }
    return shown;
  }

  test("show each movement a few times, one after the other, and then never again", () => {
    const shown = waits(new Hints(false, false), 200, ["throw", "nearer"]);
    expect(shown.slice(0, 2)).toEqual(["throw", "nearer"]);
    expect(shown.filter((kind) => kind === "throw")).toHaveLength(3);
    expect(shown).toHaveLength(6);
  });

  test("never show what somebody has done", () => {
    const hints = new Hints(false, false);
    hints.did("throw");
    expect(new Set(waits(hints, 60, ["throw", "nearer"]))).toEqual(new Set(["nearer"]));
  });
});
