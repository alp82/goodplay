import type { Word } from "./words.ts";
import { OPEN, type Place, WHEELS } from "./groups.ts";
import type { MoonSeen, Shared, Sight } from "./moments.ts";
import type { Group } from "./moons/body.ts";
import type { Moon } from "./moons/moon.ts";
import type { Moons } from "./moons/moons.ts";
import { coreOf } from "./moons/shape.ts";
import type { Parts } from "./parts.ts";
import type { Round } from "./round.ts";
import { HEAD } from "./sizes.ts";

/** What only whoever draws the picture knows. */
export type Drawn = Pick<Sight, "now" | "since" | "covers" | "meant" | "labels" | "isHeld">;

/** What effects see of this picture. */
export function sightOf({ play, round, side, approach: { zoom }, sky, spin }: Parts, drawn: Drawn): Sight {
  const { look, wheel, center, moved, pitch } = round;
  const { glass, wide, tall, isPhone, calm } = play;
  const { down, seen: there } = play.landing.part("ground");
  const ground = { x: look.x, y: look.y + down, r: look.r };
  const edge = (x: number) => ground.y - Math.sqrt(Math.max(0, look.r ** 2 - (x - look.x) ** 2));
  const seen = new Map(sky.moons.list.map((moon) => [moon, seenOf(sky.moons, moon)]));
  return {
    ...drawn, glass, wide, tall, isPhone, calm, edge, moved, pitch,
    scale: look.s, z: look.z, to: zoom.stops[zoom.level]!, inMoon: sky.opened.m / 2, at: wheel.at - round.skipped, speed: wheel.speed,
    ground, there, front: look.front, rests: round.words[round.wordAt(Math.round(wheel.rest))]!.at, die: { x: spin.die.x, y: spin.die.y },
    area: drawn.isHeld ? null : areaOf(round),
    word: round.words[center]!, group: round.blocks[round.landAt[center]!]!.land.name,
    moons: [...seen.values()], shared: sky.moons.merge.groups.map((group) => sharedOf(group, seen)),
    isGround: (at) => round.polar(at).under > 0,
    sky(x) {
      const over = drawn.covers.filter((cover) => Math.abs(cover.x - x) < cover.w * 0.6).map(({ y, w }) => y - (w * 2) / 3);
      const floor = side && look.z > 1.5 ? side.ceil : edge(x);
      return { from: HEAD, to: Math.min(tall, Math.max(HEAD, Math.min(floor, ...over))) };
    },
  };
}

function seenOf({ merge }: Moons, moon: Moon): MoonSeen {
  const { q1 = 0, q2 = 0 } = merge.body(moon) ?? {};
  return { ...moon.seen, word: moon.word, isOne: moon.with.size > 0, bend: [q1, q2] };
}
/** Where the world lies that several share, as large as its moons are seen. */
function sharedOf(group: Group<Moon>, seen: ReadonlyMap<Moon, MoonSeen>): Shared {
  const moons = group.list.flatMap(({ own }) => seen.get(own) ?? []);
  const [{ own }, at] = [group.list[0]!, moons[0]!];
  const by = at.r / Math.max(1, own.r);
  return { x: at.x + (group.x - own.x) * by, y: at.y + (group.y - own.y) * by, r: coreOf(group) * group.e * by, bend: [group.q1, group.q2], moons };
}

/** Slower than this nobody means anything by letting the planet pass, in pixels a second. */
const PASSES = 40;
/** The area that somebody means from far away. */
function areaOf(round: Round): Place | null {
  const { play: { pointer }, look: { z, r }, wheel, litArea, areas } = round;
  if (z > 0.01) return null;
  if (litArea >= 0) return areas[litArea]!.what;
  if (!pointer || Math.abs(wheel.speed) * round.pitch > PASSES) return null;
  const { turn, under } = round.polar(pointer);
  // Around the middle a group is meant, and far outside nothing.
  if (under > r * 0.65 || under < -r * 0.2) return null;
  const at = round.wrap(Math.round(round.placeBy(turn)));
  return areas.find(({ from, to }) => at >= from && at < to)?.what ?? null;
}

/** As the header says it. */
const ALL = "By feel";
/** The words that are open, the group that one stands before, or the name of the whole planet. */
export function calledBy({ round, approach: { zoom }, sky: { opened } }: Parts, isOpen: boolean): string {
  if (opened.isIn) return opened.list.map(({ word }) => word.text).join(" + ");
  if (isOpen) return round.words[round.goal]?.text ?? ALL;
  const block = zoom.to < 1 ? undefined : round.blocks[round.landAt[round.center] ?? -1];
  return block?.land.name ?? ALL;
}

/** On a phone the wall of a moon counts as this level, which is that of an open word. */
const MOON_LEVEL = 3;

const keyOf = (words: Word[]): string => words.map(({ at }) => at).join();

/** Tells the page what is open, and whoever listens where they are. */
export function tellPlace(parts: Parts, said: { open: string; offer: string; text: string; level: number }, { isHeld, passes, isOpen }: { isHeld: boolean; passes: boolean; isOpen: boolean }): void {
  const { heard, side, round, approach: { zoom }, sky } = parts;
  const { opened } = sky;
  // While a thumb still holds it, it hasn't gone anywhere.
  const now = opened.isIn ? MOON_LEVEL : zoom.level;
  if (side && !isHeld && now !== said.level) heard.onLevel((said.level = now));
  if (passes) return;
  // On the way nearer it is the word that opens, and none that passes the top before it.
  const word = round.words[zoom.to >= OPEN ? round.goal : round.wrap(Math.round(round.wheel.rest))]!;
  const open = opened.isIn ? opened.list.map((moon) => moon.word) : isOpen ? [word] : [];
  const offer = open.length > 0 ? open : sky.words;
  if (keyOf(open) !== said.open) heard.onOpen(open);
  // The same words in another order are the same offer.
  const offered = keyOf(offer.toSorted((a, b) => a.at - b.at));
  if (offered !== said.offer) heard.onOffer(offer);
  [said.open, said.offer] = [keyOf(open), offered];
  const here = parts.spin.isOnWay ? said.text : zoom.level < 2 && zoom.at < WHEELS ? round.blocks[round.landAt[round.center]!]!.land.name : word.text;
  const text = opened.isIn ? open.map((one) => one.text).join(", ") : here;
  if (text !== said.text) heard.onTell((said.text = text));
}
