import { existsSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Hair } from "../app/word-planet/effects/light/hair.ts";
import { Light } from "../app/word-planet/effects/light/light.ts";
import { Lines } from "../app/word-planet/effects/light/lines.ts";
import { edgeOf, Rings } from "../app/word-planet/effects/light/ring.ts";
import { INKS } from "../app/word-planet/effects/colors.ts";
import { DETAILS } from "../app/word-planet/effects/names/details.ts";
import { GAP, linesOf } from "../app/word-planet/effects/names/line.ts";
import { OUTLINES } from "../app/word-planet/effects/names/outlines.ts";
import { Paper } from "../app/word-planet/effects/names/paper.ts";
import type { Shape } from "../app/word-planet/effects/names/shape.ts";
import { LONG } from "../app/word-planet/effects/names/tools.ts";
import { Moving } from "../app/word-planet/effects/moving.ts";
import { Cast } from "../app/word-planet/effects/signs/cast.ts";
import type { Melted } from "../app/word-planet/effects/signs/melt.ts";
import { outlineOf } from "../app/word-planet/effects/signs/outline.ts";
import { type Picture, SHEETS, Sheets, sheetOf } from "../app/word-planet/effects/signs/sheets.ts";
import { SideSign } from "../app/word-planet/effects/signs/side-sign.ts";
import { SkySign } from "../app/word-planet/effects/signs/sky-sign.ts";
import { COLUMNS, GROUPS, OPEN, PLACES, WALL, WHEELS } from "../app/word-planet/groups.ts";
import type { Label, MoonSeen, Sight } from "../app/word-planet/moments.ts";
import type { Pass } from "../app/word-planet/paint/glass.ts";
import { type Word, wordCalled } from "../app/word-planet/words.ts";

const FOLDER = new URL("../app/word-planet/effects/signs/", import.meta.url);
const groups = GROUPS.flatMap(([area, names]) => names.map((name) => ({ area, name })));

describe("the signs", () => {
  test.each(groups)("$name has one, in the colors of its area", ({ area, name }) => {
    const sheet = sheetOf(name);
    expect(sheet && SHEETS[sheet]?.area).toBe(area);
  });

  test("belong to one group each, and none is left over", () => {
    expect(Object.values(SHEETS).flatMap((sheet) => sheet.groups).toSorted()).toEqual(groups.map(({ name }) => name).toSorted());
    expect(Object.values(SHEETS).every((sheet) => sheet.groups.length === 1)).toBe(true);
  });

  test("have their pictures and their drawings", () => {
    const names = Object.keys(SHEETS).toSorted();
    const files = readdirSync(FOLDER).filter((file) => file.endsWith(".webp")).map((file) => file.replace(".webp", ""));
    expect(files.toSorted()).toEqual(names);
    expect(names.filter((name) => !existsSync(new URL(`drawn/${name}.js`, FOLDER)))).toEqual([]);
  });

  test("the one of 'In charge of' is the chair of a boss", () => {
    expect(sheetOf("In charge of")).toBe("charge");
  });

  test.each(Object.entries(SHEETS))("%s says for every step which picture it is", (_, { parts, order }) => {
    const { come, stay, go, fast } = parts;
    expect([come[0], stay[0], go[0], fast[0], fast[1] + 1]).toEqual([0, come[1] + 1, stay[1] + 1, go[1] + 1, order.length]);
  });
});

const word = (slug: string): Word => wordCalled(slug)!;
/** A picture of a large window, with only what effects look at. `added` and `below` keep what they draw. */
function sightOf(own: Partial<Sight> = {}): Sight & { added: Pass[]; below: Pass[] } {
  const [added, below]: Pass[][] = [[], []];
  const glass = { ratio: own.isPhone ? 2 : 1, rim: 1, add: (pass: Pass) => added!.push(pass), under: (_: string, pass: Pass) => below!.push(pass) } as unknown as Sight["glass"];
  const sight = {
    now: 0, since: 20, glass, wide: 2450, tall: 1750, scale: 1.3, isPhone: false, calm: false, isHeld: false, z: WHEELS, to: WHEELS, inMoon: 0,
    ground: { x: 1225, y: 3000, r: 2050 }, there: 1, front: 0, at: 0, speed: 0, moved: 0, rests: 0, pitch: 180, word: word("adrenaline"), group: "Feelings",
    labels: [], covers: [{ game: 1, x: 1225, y: 800, w: 180 }], meant: null, area: null, die: { x: 1225, y: 1600 }, moons: [], shared: [],
    isGround: () => false, edge: () => 950, sky: () => ({ from: 76, to: 680 }), ...own,
  };
  return { ...sight, added: added!, below: below! };
}

describe("when signs stand", () => {
  /** What is there after the wheel has rested for some seconds. */
  const seenAt = (own: Partial<Sight>) => {
    const pictures: Picture[] = [];
    const cast = new Cast({ has: () => true, put: (picture) => pictures.push(picture) });
    const [moving, sign] = [new Moving(), new SkySign(cast, { now: null })];
    for (let k = 0; k < 150; k += 1) {
      const sight = sightOf(own);
      pictures.length = 0;
      moving.tick(sight);
      sign.tick(sight, moving);
      cast.tick(sight, moving.drift);
    }
    return pictures;
  };

  test.each([["groups", COLUMNS], ["words", WHEELS]])("before the %s there is that of the group in the middle", (_, z) => {
    expect(seenAt({ z, to: z }).map(({ name }) => name)).toEqual([sheetOf("Feelings")]);
  });
  test.each([["from far away", 0], ["at an open tower", OPEN], ["before a wall", WALL]])("%s there is none", (_, z) => {
    expect(seenAt({ z, to: z })).toEqual([]);
  });
  test("before the wall of a moon there is none", () => {
    expect(seenAt({ inMoon: 1 })).toEqual([]);
  });
  test("on the way in they go, and on the way out they come back just before it ends", () => {
    const stands = (z: number, to: number) => {
      const moving = new Moving();
      moving.tick(sightOf({ z: z + Math.sign(z - to) * 0.05, to }));
      moving.tick(sightOf({ z, to }));
      return moving.mayStand;
    };
    expect([stands(WHEELS + 0.1, OPEN), stands(WHEELS + 0.8, WHEELS), stands(WHEELS + 0.1, WHEELS)]).toEqual([false, false, true]);
  });
  test("none stands on a cover, and without room there is none", () => {
    const [picture] = seenAt({});
    const { h, y } = SHEETS[picture!.name]!;
    expect(picture!.y + (h - y - 3) * picture!.cell).toBeLessThanOrEqual(800 - 180 * 0.7);
    expect(seenAt({ covers: [{ game: 1, x: 1225, y: 230, w: 180 }] })).toEqual([]);
  });
  test("without movement they show one and the same picture", () => {
    const steps = new Set<number>();
    const cast = new Cast({ has: () => true, put: ({ step }) => steps.add(step) });
    const [moving, sign] = [new Moving(), new SkySign(cast, { now: null })];
    for (let k = 0; k < 100; k += 1) {
      const sight = sightOf({ calm: true });
      moving.tick(sight);
      sign.tick(sight, moving);
      cast.tick(sight, moving.drift);
    }
    expect([...steps]).toEqual([SHEETS[sheetOf("Feelings")!]!.parts.stay[0]]);
  });
});

describe("the one sign while the wheel is quick", () => {
  const [FIRST, SECOND, THIRD] = groups.slice(4, 7).map(({ name }) => name) as [string, string, string];
  const [first, second, third] = [FIRST, SECOND, THIRD].map((name) => sheetOf(name)!) as [string, string, string];
  /** A wheel that somebody turns: `runs` pixels a second for so many milliseconds, with that group in the middle. Gives what each picture showed. */
  const wheel = (has: (name: string) => boolean = () => true) => {
    const pictures: Picture[] = [];
    const melt: { now: Melted | null } = { now: null };
    const cast = new Cast({ has, put: (picture) => pictures.push(picture) });
    const [moving, sign] = [new Moving(), new SkySign(cast, melt)];
    let at = 0;
    const turn = (group: string, runs: number, takes: number, own: Partial<Sight> = {}) => Array.from({ length: Math.round(takes / 16) }, () => {
      at -= (runs * 0.016) / 180;
      const sight = sightOf({ since: 16, scale: 1, at, group, ...own });
      pictures.length = 0;
      moving.tick(sight);
      sign.tick(sight, moving);
      cast.tick(sight, moving.drift);
      return { still: pictures.map((picture) => ({ ...picture })), melted: melt.now };
    });
    return { turn };
  };

  test("is alone, goes from group to group, and becomes the one where the wheel stops", () => {
    const { turn } = wheel();
    turn(FIRST, 0, 2000);
    turn(FIRST, 3000, 300);
    const fast = [...turn(SECOND, 3000, 300), ...turn(THIRD, 3000, 300)];
    expect(fast.every(({ still, melted }) => still.length === 0 && melted !== null)).toBe(true);
    expect(new Set(fast.map(({ melted }) => `${melted!.from.name} ${melted!.to.name}`))).toEqual(new Set([`${first} ${second}`, `${second} ${third}`]));
    const slow = turn(THIRD, 0, 1500);
    expect(slow.at(-1)!.melted).toBeNull();
    expect(slow.at(-1)!.still.map(({ name }) => name)).toEqual([third]);
    // While it stops there is never none, and never more than one.
    expect(slow.every(({ still, melted }) => still.length + (melted ? 1 : 0) === 1)).toBe(true);
  });

  test("begins as what stood there and ends as what stands there, without a jump", () => {
    const { turn } = wheel();
    const all = [...turn(FIRST, 0, 1500), ...turn(FIRST, 1600, 400), ...turn(SECOND, 1600, 200), ...turn(SECOND, 0, 1500)];
    const [begins, ends] = [all.findIndex(({ melted }) => melted), all.findLastIndex(({ melted }) => melted)];
    const [stood, starts, last, stands] = [all[begins - 1]!.still[0]!, all[begins]!.melted!, all[ends]!.melted!, all[ends + 1]!.still[0]!];
    expect(starts.from.name).toBe(stood.name);
    expect([starts.t, last.t, last.to.step]).toEqual([expect.closeTo(0, 1), 1, stands.step]);
    for (const [one, other] of [[stood, starts], [last, stands]] as const) {
      expect(Math.abs(one.x - other.x)).toBeLessThan(12);
      expect(Math.abs(one.y - other.y)).toBeLessThan(6);
    }
    expect(last.cell).toBe(stands.cell);
    // A blur of less than one pixel is none.
    expect([starts.blur, last.blur].map((blur) => blur < 0.69)).toEqual([true, true]);
  });

  test("turns round with the wheel, in the middle of its way too", () => {
    const { turn } = wheel();
    turn(FIRST, 0, 1500);
    const way = [...turn(FIRST, 1800, 300), ...turn(SECOND, 1800, 130), ...turn(FIRST, -1800, 300), ...turn(FIRST, 0, 1200)].flatMap(({ melted }) => melted ?? []);
    const steps = (key: "t" | "blur" | "lean" | "x" | "y") => Math.max(...way.slice(1).map((one, k) => Math.abs(one[key] - way[k]![key]) * (one.from.name === way[k]!.from.name && one.to.name === way[k]!.to.name ? 1 : key === "t" ? 0 : 1)));
    expect(steps("t")).toBeLessThan(0.1);
    expect(steps("lean")).toBeLessThan(0.3);
    expect(steps("blur")).toBeLessThan(3);
    expect(steps("x")).toBeLessThan(24);
    expect(way.at(-1)!.t === 1 ? way.at(-1)!.to.name : way.at(-1)!.from.name).toBe(first);
  });

  test("stays what it is as long as the next sheet isn't there, and never ends as a wrong one", () => {
    const { turn } = wheel((name) => name !== second);
    turn(FIRST, 0, 1500);
    turn(FIRST, 2000, 200);
    expect(turn(SECOND, 2000, 400).every(({ melted }) => melted?.to.name === first)).toBe(true);
    const { still, melted } = turn(SECOND, 0, 1000).at(-1)!;
    expect([still, melted]).toEqual([[], null]);
  });

  test("goes quickly when somebody goes into a tower", () => {
    const { turn } = wheel();
    turn(FIRST, 0, 1500);
    turn(FIRST, 2000, 300);
    const seen = turn(FIRST, 0, 400, { z: WHEELS + 0.3, to: OPEN }).map(({ still, melted }) => still.length + (melted?.seen ?? 0));
    expect(seen[0]).toBeGreaterThan(0.5);
    expect(seen.at(-1)).toBe(0);
  });

  test("the outline of a sign follows its rows, and its soft light doesn't count", () => {
    const [w, h] = [12, 10];
    const pixels = new Uint8ClampedArray(w * h * 4);
    for (let y = 2; y < 8; y += 1) for (let x = 3; x < 9; x += 1) pixels[(y * w + x) * 4 + 3] = 255;
    pixels[3] = 40;
    const { top, low, rows } = outlineOf(pixels, { w, h, x: 6, y: 8 });
    expect([top, low, ...rows.slice(0, 2)]).toEqual([-6, -1, -3, 2]);
  });
});

describe("the sign of one group", () => {
  /** Which step it shows in each picture while somebody moves, or null where none is seen. */
  const played = (isPhone: boolean, sights: Partial<Sight>[]): (number | null)[] => {
    const pictures: Picture[] = [];
    const melt: { now: Melted | null } = { now: null };
    const cast = new Cast({ has: () => true, put: (picture) => pictures.push(picture) });
    const [moving, sign] = [new Moving(), isPhone ? new SideSign(cast) : new SkySign(cast, melt)];
    return sights.map((own) => {
      const sight = sightOf({ since: 16, isPhone, ...own });
      pictures.length = 0;
      moving.tick(sight);
      sign.tick(sight, moving);
      cast.tick(sight, isPhone ? 0 : moving.drift);
      return melt.now ? -1 : (pictures[0]?.step ?? null);
    });
  };
  /** What is wrong with it. Where it is seen it should show what it would show if nobody had moved, and it should be seen at the end, and most of the time before. */
  const faultsOf = (isPhone: boolean, sights: Partial<Sight>[]): string[] => {
    const [seen, calm] = [played(isPhone, sights), played(isPhone, sights.map(() => sights[0]!))];
    const faults = seen.flatMap((step, k) => (step === null || step === calm[k] ? [] : `picture ${k} shows step ${step} instead of ${calm[k]}`)).slice(0, 3);
    if (seen.at(-1) === null) faults.push("it isn't there at the end");
    if (seen.filter((step) => step !== null).length < sights.length * 0.6) faults.push("it is hardly ever seen");
    return faults;
  };
  const REST = 150;
  /** A wheel that goes at these speeds, in pixels a second, each for so many pictures. Gives how far it has gone in each of them. */
  const wheel = (...parts: [speed: number, pictures: number][]) => {
    let far = 0;
    return parts.flatMap(([speed, pictures]) => Array.from({ length: pictures }, () => (far += speed * 0.016)));
  };

  const high = 700;
  /** A phone: the name of the group with its words below it, all of them moved by that much. */
  const phone = (far: number, own: Partial<Sight> = {}): Partial<Sight> => {
    const label = (what: Label["what"], text: string, y: number): Label => ({ what, text, area: "mood", x: 90, y, half: 50, size: 16, turn: 0, seen: 1 });
    return {
      wide: 390, tall: high, scale: 1, pitch: 40, at: -far / 40, covers: [], ground: { x: -1700, y: 330, r: 2000 }, die: { x: 30, y: 650 }, sky: () => ({ from: 76, to: 76 }),
      labels: [label("group", "Feelings", 250 + far), ...[1, 2, 3, 4].map((k) => label("word", `word ${k}`, 250 + k * 40 + far))], ...own,
    };
  };
  test("plays on when a phone scrolls slowly or quickly within the group", () => {
    expect(faultsOf(true, wheel([0, REST], [120, 40], [0, 30], [-1100, 12], [0, 30], [1100, 10], [-300, 20], [0, 60]).map((far) => phone(far)))).toEqual([]);
  });
  test("plays on when it was out of sight below the head of a phone", () => {
    expect(faultsOf(true, wheel([0, REST], [-900, 14], [0, 20], [900, 14], [0, 60]).map((far) => phone(far)))).toEqual([]);
  });
  test("plays on when somebody comes a little nearer and lets go again, on a phone and on a computer", () => {
    const way = [...Array.from({ length: REST }, () => 0), ...Array.from({ length: 12 }, (_, k) => 0.2 * Math.sin((k / 12) * Math.PI)), ...Array.from({ length: 80 }, () => 0)];
    expect(faultsOf(true, way.map((by) => phone(0, { z: WHEELS + by })))).toEqual([]);
    expect(faultsOf(false, way.map((by) => ({ z: WHEELS + by })))).toEqual([]);
  });
  test("plays on when the wheel of a computer turns quickly within the group", () => {
    expect(faultsOf(false, wheel([0, REST], [2600, 25], [0, 40], [-1500, 40], [0, 90]).map((far) => ({ at: -far / 180 })))).toEqual([]);
  });
  test("plays on while higher covers pass below it, and stands on none of them", () => {
    const covers = [...Array.from({ length: REST }, () => 800), ...Array.from({ length: 60 }, () => 640), ...Array.from({ length: 80 }, () => 800)];
    expect(faultsOf(false, covers.map((y, k) => ({ at: Math.min(Math.max(0, k - REST), 60) / 30, covers: [{ game: 1, x: 1225, y, w: 180 }] })))).toEqual([]);
  });
  test("isn't seen while there is no room for it, and doesn't flicker", () => {
    const covers = [...Array.from({ length: REST }, () => 800), ...Array.from({ length: 60 }, () => 230), ...Array.from({ length: 80 }, () => 800)];
    const steps = played(false, covers.map((y) => ({ covers: [{ game: 1, x: 1225, y, w: 180 }] })));
    const changes = steps.filter((step, k) => k > 0 && (step === null) !== (steps[k - 1] === null));
    expect([changes.length, steps[REST + 40], steps.at(-1)! > 0]).toEqual([2, null, true]);
  });
  test("begins anew when it is that of another group", () => {
    const steps = played(true, [...wheel([0, REST]).map((far) => phone(far)), ...wheel([0, 200]).map(() => phone(0, { group: "Humor", labels: phone(0).labels!.map((label) => (label.what === "group" ? { ...label, text: "Humor" } : label)) }))]);
    expect(steps.slice(REST).filter((step) => step === 0).length).toBeGreaterThan(0);
  });
});

describe("a sheet that doesn't come", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("leaves its group without a sign, and is asked for again after half a minute", async () => {
    const asked = vi.fn<() => Promise<Response>>(() => Promise.reject(new Error("away")));
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    const sheets = new Sheets(asked);
    /** As in every picture, with time for what fails. */
    const asks = async (now: number) => {
      clock.mockReturnValue(now);
      for (let k = 0; k < 5; k += 1) {
        sheets.ask("fear");
        await Promise.resolve().then(() => {}).then(() => {}).then(() => {});
      }
      return asked.mock.calls.length;
    };
    expect([await asks(1000), await asks(30_000), await asks(31_001)]).toEqual([1, 1, 2]);
    expect([sheets.has("fear"), sheets.isBusy]).toEqual([false, false]);
  });
});

describe("the light", () => {
  const [left, right] = [["adrenaline", 700], ["loneliness", 1100]].map(([slug, x]): MoonSeen => ({ word: word(slug as string), x: x as number, y: 400, r: 180, isOne: true, bend: [0, 0] })) as [MoonSeen, MoonSeen];
  const shared = [{ x: 900, y: 400, r: 170, bend: [0, 0] as const, moons: [left, right] }];
  const areas = [left.word.area, right.word.area];
  /** How many lines there are after so many seconds. */
  const seenLines = (rings: Rings, seconds: number, own: Partial<Sight>) => {
    const lines = new Lines();
    const put = vi.spyOn(lines, "put");
    for (let t = 0; t < seconds; t += 0.02) {
      put.mockClear();
      const sight = sightOf(own);
      rings.tick(sight);
      rings.put(lines, sight);
    }
    return put.mock.calls.length;
  };

  test("runs down both sides of the seam where two moons have met, and is gone after 2.6 seconds", () => {
    const rings = new Rings();
    rings.hear({ what: "joined", at: { x: 900, y: 400 }, areas });
    const own = { moons: [right, left], shared };
    expect([seenLines(rings, 1, own), seenLines(rings, 1.7, own)]).toEqual([2, 0]);
  });
  test("goes with both when they part, and is gone after 0.8 seconds", () => {
    const rings = new Rings();
    rings.hear({ what: "parted", at: { x: 900, y: 400 } });
    expect([seenLines(rings, 0.4, { moons: [left, right] }), seenLines(rings, 0.6, { moons: [left, right] })]).toEqual([2, 0]);
  });
  test("doesn't play before the wall of a moon", () => {
    const rings = new Rings();
    rings.hear({ what: "joined", at: { x: 900, y: 400 }, areas });
    expect(seenLines(rings, 0.5, { moons: [left, right], shared, inMoon: 1 })).toBe(0);
  });
  test("lies on the edge of something squeezed", () => {
    const round = { x: 0, y: 0, r: 100, bend: [0.2, 0] as const };
    expect(edgeOf(round, 0, 0)).toEqual({ x: 125, y: 0 });
    expect(edgeOf(round, Math.PI / 2, 0).y).toBeCloseTo(100 / 1.2);
  });
  test("comes to rest in the middle once the wheel has stopped", () => {
    const [hair, lines] = [new Hair(), new Lines()];
    const put = vi.spyOn(lines, "put");
    const middle = (runs: number, pictures: number) => {
      for (let k = 0; k < pictures; k += 1) hair.tick(sightOf(), runs);
      hair.put(lines, sightOf());
      return put.mock.lastCall![0].path(0).x;
    };
    expect(middle(2000, 40)).toBeGreaterThan(1400);
    expect(middle(0, 300)).toBeCloseTo(1225, 0);
  });
  test("is none of it for whoever wants less movement, and the edge keeps its own line", () => {
    const [light, moving, sight] = [new Light(), new Moving(), sightOf({ calm: true, moons: [left, right], shared, meant: { game: 3, x: 1, y: 1, w: 200 } })];
    light.hear({ what: "joined", at: { x: 900, y: 400 }, areas });
    moving.tick(sight);
    light.tick(sight, moving);
    expect([sight.added, sight.below, sight.glass.rim]).toEqual([[], [], 1]);
  });
});

describe("the names from far away", () => {
  const [W, H, HEAD, FOOT] = [120, 44, 17, 31];
  /** Six letters that are only blocks, seven pixels wide. */
  const letters = [0, 1, 2, 3, 4, 5].map((k) => ({ x0: 24 + k * 12, x1: 30 + k * 12, top: HEAD }));
  const far = Float32Array.from({ length: W * H }, (_, k) => {
    const [x, y] = [k % W, Math.floor(k / W)];
    return Math.min(...letters.map(({ x0, x1 }) => {
      const [dx, dy] = [Math.max(x0 - x, x - x1), Math.max(HEAD - y, y - FOOT)];
      return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.5;
    }));
  });
  const steps = linesOf(far, W, H);
  let step = steps.next();
  while (!step.done) step = steps.next();
  const shape: Shape = { w: W, h: H, x: W / 2, y: 26, far, letters, head: HEAD, foot: FOOT, ...step.value };
  const drawn = (area: (typeof PLACES)[number], t: number, n: number) => {
    const paper = new Paper(shape, INKS[area]);
    OUTLINES[area](paper, t, n);
    if (t >= 0) DETAILS[area](paper, t, n);
    return paper.data;
  };

  test("have a line that lies around the letters and closes", () => {
    expect([...shape.line].every((k) => far[k]! > GAP && far[k]! < GAP + 1.5)).toBe(true);
    expect(Math.min(...shape.along)).toBeLessThan(0.01);
    expect(Math.max(...shape.along)).toBeGreaterThan(0.95);
  });
  test.each(PLACES)("%s does something, and never on its letters", (area) => {
    const rests = drawn(area, -1, 0).join();
    for (let n = 0; n < 4; n += 1) {
      let moves = 0;
      for (let t = 0; t < LONG; t += 0.1) {
        const data = drawn(area, t, n);
        if (data.join() !== rests) moves += 1;
        expect(far.findIndex((deep, k) => deep < -0.45 && data[k * 4 + 3]! > 0)).toBe(-1);
      }
      expect(moves).toBeGreaterThan(8);
    }
  });
});
