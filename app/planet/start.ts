import type { GameCard } from "../../core/catalog/search.ts";
import { addressOf } from "../components/arriving.ts";
import { Cards } from "./cards.ts";
import { Globe } from "./globe.ts";
import { dot, type Ground, halfOf, pointOf, readGround } from "./ground.ts";
import { Labels } from "./labels.ts";
import { clamp, HALF, type Told } from "./motion.ts";
import { Pilot } from "./pilot.ts";
import type { Hanging } from "./spot.ts";

/** Everything that draws and flies. It comes after the page, so that no page waits for it. */
export interface Planet {
  pilot: Pilot;
  cards: Cards;
  ground: Ground;
}

export interface Listener extends Pick<Told, "onSteer" | "isCovered" | "onSpread"> {
  onShow: (card: GameCard | null) => void;
  onOpen: (card: GameCard, hanging: Hanging) => void;
}

export async function startPlanet({ file, sky }: { file: string; sky: HTMLElement }, { onShow, onOpen, ...page }: Listener): Promise<Planet> {
  const ground = await readGround(file);
  const canvas = newCanvas();
  const globe = new Globe(canvas, ground);
  const cards = new Cards(ground);
  let shown = -1;
  const pilot: Pilot = new Pilot(globe, new Labels(sky, ground.head.regions), {
    ...page,
    onShow: (index) => {
      shown = index;
      onShow(index < 0 ? null : cards.get(index));
    },
    onOpen: (index) => void cards.bring(index).then((card) => card && onOpen(card, hangingOf(globe, index, card))),
  });
  globe.imageOf = (index) => {
    const image = cards.get(index)?.coverImageId;
    return image ? addressOf(image, "cover_big") : null;
  };
  cards.onCome = () => {
    if (shown >= 0) onShow(cards.get(shown));
    pilot.wake();
  };
  return { pilot, cards, ground };
}

/** A new one each time, because what one has drawn on is given back when somebody leaves. */
function newCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", "Planet of all games");
  canvas.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight + - Enter Escape");
  return canvas;
}

function hangingOf(globe: Globe, index: number, card: GameCard): Hanging {
  const { x, y } = globe.screen(pointOf(globe.land, index), 0.01);
  const tall = globe.tallOf(index);
  return { image: card.coverImageId ? addressOf(card.coverImageId, "cover_big") : "", left: x - tall * 0.375, top: y - tall / 2, width: tall * 0.75 };
}

/** With more than this somebody has asked for a kind of game, and sees where on the planet those are. */
const MANY = 240;
/** From far away the planet is seen from the side, so that its regions are read from left to right. */
const UPRIGHT = 1.1;
/** So many of the closest are in sight around the best one. */
const TOGETHER = 9;

/** Flies to what was found: to the only one, to the best with others around it, or so high that one sees where all of them are. */
export function flyToFound({ pilot, ground }: Planet, found: number[], best: number): void {
  if (found.length === 1) return pilot.flyTo(best);
  if (found.length > MANY) return pilot.fly({ ...middleOfAll(ground, found), high: pilot.whole });
  const at = pilot.viewOf(best);
  const middle = pointOf(ground, best);
  const away = found.map((index) => Math.acos(clamp(dot(middle, pointOf(ground, index)), -1, 1))).toSorted((one, other) => one - other);
  const reach = Math.max(away[Math.min(TOGETHER, found.length) - 1]!, halfOf(ground, best) * 5);
  // The best one is in the middle, because the one there is named.
  pilot.fly({ ...at, high: clamp(reach / HALF / 0.7, 0.34, 1.6) });
}

function middleOfAll(ground: Ground, found: number[]): { lat: number; lon: number } {
  const sum = [0, 0, 0];
  for (const index of found) for (const [k, value] of pointOf(ground, index).entries()) sum[k]! += value;
  const length = Math.hypot(...sum) || 1;
  return { lat: clamp(Math.asin(sum[1]! / length), -UPRIGHT, UPRIGHT), lon: Math.atan2(sum[0]!, sum[2]!) };
}

const LEAST = [{ most: 14, pixels: 92 }, { most: 60, pixels: 66 }, { most: 240, pixels: 46 }, { most: 1500, pixels: 26 }];
/** How high a found cover is at least, in pixels, so that a few of them can be seen from far away. */
export function leastFor(count: number, isPhone: boolean): number {
  const { pixels } = LEAST.find(({ most }) => count <= most) ?? { pixels: 0 };
  return pixels * (isPhone ? 0.8 : 1);
}
