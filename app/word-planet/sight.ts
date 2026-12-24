import type { Sight } from "./moments.ts";
import type { Parts } from "./parts.ts";
import { HEAD } from "./sizes.ts";

/** What effects see of this picture. */
export function sightOf({ play, round, side, approach: { zoom }, sky }: Parts, drawn: Pick<Sight, "now" | "since" | "covers" | "labels" | "isHeld">): Sight {
  const { look, wheel, center, moved } = round;
  const { glass, wide, tall, isPhone, calm } = play;
  const edge = (x: number) => look.y - Math.sqrt(Math.max(0, look.r ** 2 - (x - look.x) ** 2));
  return {
    ...drawn, glass, wide, tall, isPhone, calm, edge, moved,
    scale: look.s, z: look.z, to: zoom.stops[zoom.level]!, inMoon: sky.opened.m / 2, at: wheel.at, speed: wheel.speed,
    ground: { x: look.x, y: look.y, r: look.r },
    word: round.words[center]!, group: round.blocks[round.landAt[center]!]!.land.name,
    moons: sky.moons.list.map((moon) => ({ ...moon.seen, word: moon.word, isOne: moon.with.size > 0 })),
    isGround: (at) => round.polar(at).under > 0,
    sky(x) {
      const over = drawn.covers.filter((cover) => Math.abs(cover.x - x) < cover.w * 0.6).map(({ y, w }) => y - (w * 2) / 3);
      const ground = side && look.z > 1.5 ? side.ceil : edge(x);
      return { from: HEAD, to: Math.min(tall, Math.max(HEAD, Math.min(ground, ...over))) };
    },
  };
}
