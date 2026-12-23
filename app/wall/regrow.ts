import { EASE_IN_OUT, EASE_OUT } from "./motion.ts";

/**
 * Moves the covers of a wall from where they hung to where they hang now, each
 * to its new size. It starts from what is on the screen at that moment, so
 * someone who picks another side halfway turns the covers around without a jump.
 */

const MOVE = { duration: 460, easing: EASE_IN_OUT };
/** The covers have all but arrived by then, so no words lie over another one. */
const WORDS_IN = { duration: 180, delay: 330, easing: "ease", fill: "backwards" } as const;
const COME = { duration: 260, delay: 220, easing: EASE_OUT, fill: "backwards" } as const;
const LEAVE = { duration: 130, easing: "ease", fill: "forwards" } as const;

let byHand = false;

/** Says whether the next change comes from a mouse or a finger. What the keyboard does happens at once. */
export function noteHand(used: boolean) {
  byHand = used;
}

interface Hung {
  brick: HTMLElement;
  /** Where the whole brick was, and where its cover was on the screen, on the way or at rest. */
  room: DOMRect;
  cover: DOMRect;
  picture: string | undefined;
}

export type HungBefore = Map<string, Hung>;

const bricksOf = (wall: HTMLElement) => [...wall.querySelectorAll<HTMLElement>(":scope > .brick:not([inert])")];
const coverOf = (brick: HTMLElement) => brick.querySelector<HTMLElement>(".cover")!;

/** How the wall hangs before it changes, or null when it should change without moving. */
export function hungBefore(wall: HTMLElement): HungBefore | null {
  if (!byHand || matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return new Map(
    bricksOf(wall).map((brick) => {
      const cover = coverOf(brick);
      return [brick.dataset.game!, { brick, room: brick.getBoundingClientRect(), cover: cover.getBoundingClientRect(), picture: cover.querySelector("img")?.currentSrc }];
    }),
  );
}

export function regrow(wall: HTMLElement, before: HungBefore) {
  byHand = false;
  const bricks = bricksOf(wall);
  for (const brick of bricks) for (const animation of moving(brick)) animation.cancel();
  // All is measured before anything moves, so the browser lays the wall out once.
  const now = bricks.map((brick) => ({ brick, cover: coverOf(brick).getBoundingClientRect() }));
  const { left, top } = wall.getBoundingClientRect();

  for (const { brick, cover } of now) {
    const old = before.get(brick.dataset.game!);
    before.delete(brick.dataset.game!);
    if (!inSight(cover) && !(old && inSight(old.cover))) continue;
    if (!old) {
      brick.animate([{ opacity: 0, transform: "scale(0.95)" }, {}], COME);
      continue;
    }
    const scale = old.cover.width / cover.width;
    const [x, y] = [old.cover.left - cover.left, old.cover.top - cover.top];
    const sameSize = Math.abs(scale - 1) < 0.01;
    if (sameSize && Math.hypot(x, y) < 1) continue;
    const tile = brick.querySelector<HTMLElement>(".tile")!;
    const words = brick.querySelector<HTMLElement>(".caption")!;
    tile.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], MOVE);
    words.animate([{ opacity: 0 }, {}], WORDS_IN);
    if (sameSize) continue;
    // A bigger cover loads a bigger picture. Until that is there, the one from before holds its place.
    if (scale < 1 && old.picture) coverOf(brick).style.background = `url(${old.picture}) center / cover`;
    // The words keep their size and stay below the lower edge of the cover.
    coverOf(brick).animate([{ transform: `scale(${scale})` }, { transform: "none" }], MOVE);
    if (getComputedStyle(tile).flexDirection === "column") {
      words.animate([{ transform: `translateY(${(scale - 1) * cover.height}px)` }, { transform: "none" }], MOVE);
    }
    // The light of the biggest covers comes on last. One that goes out fades by itself.
    if (brick.dataset.size === "4") tile.animate([{ opacity: 0 }, {}], { ...COME, pseudoElement: "::before" });
  }
  for (const gone of before.values()) if (inSight(gone.cover)) fadeAway(wall, gone, left, top);
}

function* moving(brick: HTMLElement): Generator<Animation> {
  for (const animation of brick.getAnimations({ subtree: true })) if (!(animation instanceof CSSTransition)) yield animation;
}

/** A game that left the wall is no longer there. What fades is what was seen of it. */
function fadeAway(wall: HTMLElement, { brick, room }: Hung, left: number, top: number) {
  const image = brick.cloneNode(true) as HTMLElement;
  image.inert = true;
  Object.assign(image.style, {
    gridArea: "auto",
    position: "absolute",
    zIndex: "0",
    left: `${room.left - left}px`,
    top: `${room.top - top}px`,
    width: `${room.width}px`,
    height: `${room.height}px`,
  });
  wall.append(image);
  image.animate([{}, { opacity: 0 }], LEAVE).finished.then(
    () => image.remove(),
    () => image.remove(),
  );
}

function inSight({ top, bottom }: DOMRect): boolean {
  return bottom > -200 && top < innerHeight + 200;
}
