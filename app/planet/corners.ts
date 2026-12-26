import { HIGHEST_PEAK } from "../../core/planet/address.ts";
import { isCoarse } from "../corners/held.ts";
import { leadsByKeys } from "../corners/hands.ts";
import { offStage, onStage, type Spot } from "../corners/stage.ts";
import { followList, ownList } from "../taste/store.ts";
import type { Cards } from "./cards.ts";
import type { Globe } from "./globe.ts";
import type { Ground } from "./ground.ts";
import type { Hand } from "./motion.ts";
import type { Pilot } from "./pilot.ts";
import { RISE } from "./shaders.ts";

type Lies = Omit<Spot, "id" | "name"> & { facing: number };

/** Where the shader draws a cover (`shaders.ts`): the best stand out of the ground, and the one that is meant comes closer. */
function drawnAt(globe: Globe, index: number, height: number): Lies {
  const { crowd, risen } = globe;
  const peak = height / HIGHEST_PEAK;
  const up = crowd.pointOf(index);
  const ground = Math.max(0, (crowd.radius - 0.8) * 5);
  const isUp = (risen[0] === index ? risen[1]! : 0) + (risen[2] === index ? risen[3]! : 0);
  const far = crowd.outOf(index) * (1 + peak * RISE * ground + isUp * 0.013);
  const half = crowd.halfOf(index) * (0.955 + peak * 0.06 * ground + isUp * 0.09) * 0.75;
  const long = Math.hypot(up[2], up[0]) || 1;
  const side = [up[0] * far + (up[2] / long) * half, up[1] * far, up[2] * far - (up[0] / long) * half] as const;
  const out = Math.hypot(...side);
  const middle = globe.spot(up, far);
  const edge = globe.spot([side[0] / out, side[1] / out, side[2] / out], out);
  const [dx, dy] = [edge.x - middle.x, edge.y - middle.y];
  return { x: middle.x, y: middle.y, facing: middle.facing, w: 2 * Math.hypot(dx, dy), turn: Math.atan2(dy, dx) };
}

/** Whether a hand is on a cover as it is drawn. The one that is meant is much larger than its place, and lies over its neighbors. */
export function isOn({ x, y, w, turn, facing }: Lies, at: Hand): boolean {
  if (facing < SEEN || w < WIDE_ENOUGH) return false;
  const [dx, dy, c, s] = [at.x - x, at.y - y, Math.cos(turn), Math.sin(turn)];
  return Math.abs(dx * c + dy * s) < w / 2 && Math.abs(dy * c - dx * s) < w / 1.5;
}
/** What faces us less than this lies behind the edge, and on a smaller cover nobody can aim at a part of it. */
const [SEEN, WIDE_ENOUGH] = [0.12, 40];
/** Milliseconds between two looks at what lies over the planet. */
const LOOKS_AGAIN = 200;
/** So far the signs keep away from it. */
const APART = 8;

/** Shows the corners of the covers that are near. */
export function cornersOn({ pilot, cards, games: { ids, peaks } }: { pilot: Pilot; cards: Cards; games: Ground["games"] }): () => void {
  const { globe } = pilot;
  const spotOf = (index: number): Spot | null => {
    if (index < 0) return null;
    const { facing, ...lies } = drawnAt(globe, index, peaks[index]!);
    const [up, { eye, crowd, width, height }] = [globe.crowd.pointOf(index), globe];
    // Close above the ground the horizon is near, and what is behind it would shine through.
    const isBehind = up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2] < crowd.radius || facing < SEEN;
    if (isBehind || Math.abs(lies.x - width / 2) > width / 2 + lies.w || Math.abs(lies.y - height / 2) > height / 2 + lies.w) return null;
    return { id: ids[index]!, name: cards.get(index)?.name ?? "", ...lies };
  };
  let said: number[] = [];
  let previous: readonly number[] | null | undefined;
  let left: number[] = [];
  const reads = () => {
    const own = new Set([...ownList.state.verdicts.keys(), ...ownList.state.states.keys()]);
    said = own.size === 0 ? [] : [...ids].flatMap((id, index) => (own.has(id) ? [index] : []));
    previous = undefined;
    pilot.wake();
  };
  reads();
  const stops = followList(reads);

  pilot.isOn = (index, at) => globe.landed === 1 && isOn(drawnAt(globe, index, peaks[index]!), at);
  const floorFor = floorOf();
  pilot.onDrawn = ({ hovered, shown }) => {
    const isByKeys = leadsByKeys() && document.activeElement === globe.canvas;
    const meant = isByKeys ? shown : hovered;
    const isNear = (index: number) => index >= 0 && globe.landed === 1 && pilot.opens(index);
    const { found } = globe.crowd;
    if (previous !== found) {
      previous = found;
      const matches = found && said.length ? new Set(found) : null;
      left = matches ? said.filter((index) => matches.has(index)) : said;
    }
    onStage({
      hears: globe.canvas,
      meant: isNear(meant) && (isByKeys || !isCoarse()) ? spotOf(meant) : null,
      isByKeys,
      // With a finger it is the one in the middle, whose name stands below.
      spots: () => (globe.landed < 1 ? [] : [...new Set([...(isCoarse() && isNear(shown) ? [shown] : []), ...left])].flatMap((index) => spotOf(index) ?? [])),
      floorFor,
    });
  };
  return () => {
    stops();
    offStage(globe.canvas);
  };
}

/** The line, the name of the cover in the middle and the buttons for the zoom lie over the foot of a cover that reaches there. */
function floorOf(): (spot: Spot) => number {
  let lookedAt = -Infinity;
  let [line, over]: [number, DOMRect[]] = [Infinity, []];
  return ({ x, y, w }) => {
    if (performance.now() - lookedAt > LOOKS_AGAIN) {
      lookedAt = performance.now();
      line = document.querySelector(".line")?.getBoundingClientRect().top ?? innerHeight;
      over = [...document.querySelectorAll(".planet-plate, .planet-tools")].map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 0);
    }
    const foot = Math.min(y + w / 1.5, line);
    const beside = over.filter(({ left, right, top, bottom }) => left < x + w / 2 && right > x - w / 2 && top < foot + APART && bottom > foot - 60);
    return Math.min(line, ...beside.map(({ top }) => top)) - APART;
  };
}
