import { isCoarse } from "../corners/held.ts";
import { offStage, onStage, SHOWS, type Spot } from "../corners/stage.ts";
import { ownList } from "../taste/store.ts";
import type { Hit, Play } from "./play.ts";
import type { Scene } from "./scene.ts";

interface Parts {
  element: HTMLElement;
  play: Play;
  scene: Scene;
}
/** How far from the middle of a cover, in its widths, its two corners are. */
const [ASIDE, BELOW] = [0.4, 0.58];
const APART = 8;

/** Shows the corners of the covers that are near. `hits` are all of this picture, and `meant` is the one that comes closer. */
export function cornersOn({ element, play, scene }: Parts, { hits, meant }: { hits: Hit[]; meant: Hit | null }): void {
  const { book, veil } = play;
  /** A veiled cover has no name and no sign, and nothing can be said about it. */
  const spotOf = (hit: Hit): Spot | null => {
    const told = veil.isTold(hit.secret ?? 0, hit.game) ? book.told(hit.game) : undefined;
    return told ? { id: told.id, name: told.name, x: hit.x, y: hit.y, w: hit.w, turn: hit.turn ?? 0 } : null;
  };
  /** Something may lie over its corners, and the sign would lie on that. */
  const isFree = ({ game, x, y, w, turn = 0 }: Hit) => {
    if (scene.isBelowGround({ x, y: y + w * 0.6 }) || scene.isUnderMenu(y + w * 0.6)) return false;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [-ASIDE, ASIDE].every((side) => play.hit({ x: x + (side * c - BELOW * s) * w, y: y + (side * s + BELOW * c) * w })?.game === game);
  };
  const isSeen = ({ x, y, w }: Hit) => w >= SHOWS && x > -w && y > -w && x < play.wide + w && y < play.deep + w;
  const { verdicts, states } = ownList.state;
  const isFinger = isCoarse() && scene.isNear;
  onStage({
    hears: element,
    meant: meant && scene.isNear ? spotOf(meant) : null,
    isByKeys: scene.isByKeys,
    spots: () => hits.flatMap((hit) => {
      const spot = isSeen(hit) ? spotOf(hit) : null;
      return spot && (isFinger || verdicts.has(spot.id) || states.has(spot.id)) && isFree(hit) ? [spot] : [];
    }),
    floorFor: () => play.tall - APART,
  });
}
export const cornersGo = offStage;
