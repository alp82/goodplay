import { flock, isCalm, type Perch } from "./flock.ts";
import { type Disc, type LeftPlanet, real, wallLeft } from "./left.ts";

/** Where the small planet or the door stands in the line. The large one flies into it, and out of it. */
function doorAt(): Disc {
  const box = document.querySelector(".way-sign")?.getBoundingClientRect();
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width / 2 } : { x: innerWidth / 2, y: innerHeight, r: 10 };
}

const EASE = "cubic-bezier(0.4, 0, 0.1, 1)";
const intoDoor = ({ x, y, r }: Disc) => {
  const door = doorAt();
  return `translate(${door.x - x}px, ${door.y - y}px) scale(${door.r / r})`;
};

/** What of a planet can be a disc. Of one that is larger than the window it is the middle of the window. */
function coreOf({ x, y, r }: Disc): { core: Disc; isWhole: boolean } {
  const most = Math.min(innerWidth, innerHeight) * 0.47;
  return r * 1.01 <= most * 1.2 ? { core: { x, y, r: r * 1.01 }, isWhole: true } : { core: { x: innerWidth / 2, y: innerHeight * 0.46, r: most }, isWhole: false };
}
const roundOf = ({ x, y }: Disc, r: number) => `circle(${r}px at ${x}px ${y}px)`;
const everything = () => Math.hypot(innerWidth, innerHeight);

/** The planet as it was, as a disc that shrinks into the line. */
export function putAway({ picture, disc }: LeftPlanet): void {
  const element = document.createElement("div");
  element.className = "flock-planet";
  picture.style.cssText = "width:100%;height:100%;display:block";
  element.append(picture);
  document.body.append(element);
  const { core, isWhole } = coreOf(disc);
  element.style.transformOrigin = `${core.x}px ${core.y}px`;
  const small = intoDoor(core);
  element.animate([{ clipPath: roundOf(core, isWhole ? core.r : everything() * 0.62) }, { clipPath: roundOf(core, core.r) }], { duration: 240, easing: "ease-out", fill: "both" });
  const move = element.animate([{ transform: "none", opacity: 1 }, { transform: small, opacity: 0.9, offset: 0.92 }, { transform: small, opacity: 0 }], { duration: 620, easing: EASE, fill: "both" });
  void move.finished.finally(() => element.remove());
}
/** And the real one comes out of it again. It turns and takes a hand from the first moment. */
export function bringOut(canvas: HTMLElement, disc: Disc): void {
  const { core } = coreOf(disc);
  canvas.style.transformOrigin = `${core.x}px ${core.y}px`;
  // Its sky is a part of the picture, and comes last.
  canvas.animate([{ transform: intoDoor(core), opacity: 0.6 }, { opacity: 1, offset: 0.2 }, { transform: "none", opacity: 1 }], { duration: 560, easing: EASE, fill: "backwards" });
  canvas.animate([{ clipPath: roundOf(core, core.r * 1.02) }, { clipPath: roundOf(core, core.r * 1.03), offset: 0.55 }, { clipPath: roundOf(core, everything()) }], { duration: 900, easing: "ease-in-out", fill: "backwards" });
}

interface Coming {
  isThere: (of: LeftPlanet["of"], canvas: HTMLElement, disc: Disc) => void;
  /** The planet didn't start, or somebody went on before it did. What still waits for it goes out. */
  isOver: () => void;
}

/** A planet comes out of the line. The covers of the grid lift off and wait until it knows where they belong. */
export function comeFromWall(): Coming | null {
  const left = wallLeft.take();
  if (!left || isCalm() || !("planet" in document.documentElement.dataset)) return null;
  let there: { of: LeftPlanet["of"]; disc: Disc } | null = null;
  let isOver = false;
  document.documentElement.dataset.planetComes = "";
  const [x, y] = [innerWidth / 2, innerHeight * 0.45];
  for (const [k, { id, place, image, element, from }] of left.games.entries()) {
    const lifted: Perch = { x: x + (from.x - x) * 0.72, y: y + (from.y - y) * 0.72, w: from.w * 0.62, waits: true };
    flock.send({ id, image, element, from, goal: () => (there ? (real(there.of(place)) ?? { x: there.disc.x, y: there.disc.y, w: 14, isHidden: true }) : isOver ? { ...lifted, isHidden: true } : lifted), wait: Math.min(120, k * 6), fades: true });
  }
  const letNames = () => delete document.documentElement.dataset.planetComes;
  return {
    isOver() {
      if (there) return;
      isOver = true;
      letNames();
    },
    isThere(of, canvas, disc) {
      there = { of, disc };
      bringOut(canvas, disc);
      setTimeout(letNames, 420);
    },
  };
}
