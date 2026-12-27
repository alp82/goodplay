import type { GameCard } from "../../core/catalog/search.ts";
import { besideOf } from "../back/around.ts";
import type { Beside } from "../back/from.ts";
import { addressOf } from "../components/arriving.ts";
import { Cards } from "./cards.ts";
import { letGo } from "./ghost.ts";
import { cornersOn } from "./corners.ts";
import { Globe } from "./globe.ts";
import { type Ground, readGround } from "./ground.ts";
import { Labels } from "./labels.ts";
import { failed } from "./lost.ts";
import type { View } from "./camera.ts";
import type { Told } from "./motion.ts";
import { Names } from "./names.ts";
import { Pilot } from "./pilot.ts";
import { type Hanging, readSpot } from "./spot.ts";
import type { PlanetData, PlanetGround } from "./stage";
import { planetOfAll } from "../texts/planet.ts";

/** How high above the ground one sees a game among its neighbours, for whoever comes from its page. */
const AROUND = 0.44;
/** Milliseconds that a cover is looked at before the planet opens around it. */
const RESTS = 380;

type Found = Pick<PlanetGround, "found" | "first" | "hasFront">;
interface Beginning {
  data: PlanetData;
  search: string;
  cameBack: boolean;
}

/** Everything that draws and flies. It comes after the page, so that no page waits for it. */
export interface Planet {
  pilot: Pilot;
  cards: Cards;
  ground: Ground;
  /** Where the names of its regions stand. */
  names: HTMLElement;
  /** Stands where somebody was, or where the page says. */
  begin: (at: Beginning, ghost: HTMLImageElement) => void;
  /** Shows what was found. Another page of the same list finds the same games, and moves nothing. `from` is the address for whoever comes back to it. */
  show: (ground: Found, from: string | null) => void;
  /** The same for one that goes on for another one, and stays where that one is. */
  showLike: (ground: Found, other: Pilot) => void;
  /** From now on the page hears at which cover somebody looks, and at once what it missed. */
  speak: () => void;
  leave: () => void;
}

export interface Listener extends Pick<Told, "onOther"> {
  onShow: (card: GameCard | null) => void;
  onOpen: (card: GameCard, hanging: Hanging, beside: Beside[]) => void;
}

export async function startPlanet({ file, sky, isSilent = false }: { file: string; sky: HTMLElement; isSilent?: boolean }, { onShow, onOpen, ...page }: Listener): Promise<Planet> {
  const ground = await readGround(file);
  const canvas = newCanvas();
  const globe = globeOn(canvas, ground);
  const cards = new Cards(ground, page.onOther);
  // Two have their names in the same sky for a moment, when one takes the place of the other.
  const names = document.createElement("div");
  sky.append(names);
  let shown = -1;
  const tell = () => isSilent || onShow(shown < 0 ? null : cards.get(shown));
  const pilot: Pilot = new Pilot(globe, { labels: new Labels(names, ground.head.regions), names: new Names(names) }, {
    ...page,
    onShow: (index) => {
      shown = index;
      tell();
    },
    onOpen: (index, current) => void cards.bring(index).then((card) => card && !isSilent && current() && onOpen(card, hangingOf(globe, index, card), besideOn(globe, index, cards))),
  });
  globe.imageOf = (index) => {
    const image = cards.get(index)?.coverImageId;
    return image ? addressOf(image, "cover_big") : null;
  };
  cards.onCome = () => {
    if (shown >= 0) tell();
    pilot.wake();
  };
  // While it waits out of sight for its turn, the corners belong to the one before it.
  const hangs = () => cornersOn({ pilot, cards, games: ground.games });
  let goes = isSilent ? null : hangs();
  const speak = () => {
    isSilent = false;
    goes ??= hangs();
    tell();
  };
  const leave = () => {
    isSilent = true;
    goes?.();
    pilot.leave();
    names.remove();
  };
  /** What it shows already. */
  let known: string | null = null;
  const keyOf = ({ found, first, hasFront }: Found) => (found === null ? "" : `${found} ${first.join()} ${hasFront}`);
  const show = (what: Found, from: string | null) => {
    const [before, key] = [known, keyOf(what)];
    if (before === key) return;
    known = key;
    const isFirst = before === null;
    const found = numbersOf(what);
    // The whole planet is there already.
    if (isFirst && !found) return;
    const spot = isFirst && from !== null ? readSpot() : null;
    const isWhereItWas = spot !== null && spot.search === from;
    pilot.find(found, { isAtOnce: isFirst, side: isWhereItWas ? spot.side : null, front: frontOf(what) });
    // Whoever comes back is where they were.
    if (!isWhereItWas) pilot.lookThere(isFirst);
  };
  const showLike = (what: Found, { side }: Pilot) => {
    known = keyOf(what);
    const found = numbersOf(what);
    if (found) pilot.find(found, { isAtOnce: true, side, front: frontOf(what) });
  };
  return { pilot, cards, ground, names, begin: (at, ghost) => beginAt(pilot, at, ghost), show, showLike, speak, leave };
}

function globeOn(canvas: HTMLCanvasElement, ground: Ground): Globe {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw failed(gl);
  try {
    return new Globe(gl, ground);
  } catch (error) {
    throw failed(gl, error);
  }
}

const frontOf = ({ first, hasFront }: Found): number => (hasFront ? first.length : 0);
/** The numbers of what was found, the best ones first. */
function numbersOf({ found: bits, first }: Found): number[] | null {
  if (bits === null) return null;
  const ahead = new Set(first);
  return [...first, ...readBits(bits).filter((index) => !ahead.has(index))];
}
function readBits(bits: string): number[] {
  const bytes = Uint8Array.from(atob(bits), (letter) => letter.charCodeAt(0));
  const found: number[] = [];
  for (const [at, byte] of bytes.entries()) for (let bit = 0; bit < 8; bit += 1) if (byte & (1 << bit)) found.push(at * 8 + bit);
  return found;
}

function beginAt(pilot: Pilot, { data, search, cameBack }: Beginning, ghost: HTMLImageElement): void {
  const spot = readSpot();
  if (cameBack && spot?.search === search) {
    pilot.resume(spot.view);
    setTimeout(() => void letGo(ghost), RESTS);
  } else if (data.from) {
    const { index } = data.from;
    pilot.resume(pilot.viewOf(index));
    setTimeout(() => {
      void letGo(ghost);
      pilot.flyTo(index, AROUND);
    }, RESTS);
  } else {
    const view: View = { ...data.start, high: pilot.whole };
    if (data.found === null) pilot.begin(view);
    else pilot.resume(view);
  }
}

/** Milliseconds between two looks whether the next one can take over, and after so many it does also without all of its pictures. */
const [LOOKS_AGAIN, LONG_ENOUGH] = [80, 6_000];

/** Another planet at the same place as this one, for when the server has a newer map. It waits out of sight until its pictures are there and nobody steers. Null when it isn't wanted any more. */
export async function startBeside(before: Planet, { ground, sky, isWanted }: { ground: PlanetGround; sky: HTMLElement; isWanted: () => boolean }, listener: Listener): Promise<Planet | null> {
  const next = await startPlanet({ file: ground.file, sky, isSilent: true }, listener);
  const [{ pilot }, { pilot: old }] = [next, before];
  const { canvas } = pilot.globe;
  for (const part of [canvas, next.names]) part.style.visibility = "hidden";
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  old.globe.canvas.after(canvas);
  pilot.sizeLike(old);
  pilot.takeOver(old);
  next.showLike(ground, old);
  const since = performance.now();
  const canGo = () => old.isAtRest && (performance.now() - since > LONG_ENOUGH || (pilot.globe.hasDrawn && !pilot.globe.isBusy));
  while (isWanted() && !canGo()) await new Promise((then) => setTimeout(then, LOOKS_AGAIN));
  if (!isWanted()) {
    next.leave();
    canvas.remove();
    return null;
  }
  pilot.takeOver(old);
  for (const part of [canvas, next.names]) for (const what of ["visibility", "position", "inset"]) part.style.removeProperty(what);
  next.speak();
  return next;
}

/** A new one each time, because what one has drawn on is given back when somebody leaves. */
function newCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", planetOfAll);
  canvas.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight + - Enter Escape");
  return canvas;
}

/** What hangs around a cover, as somebody sees it. */
function besideOn(globe: Globe, index: number, cards: Cards): Beside[] {
  const hungAt = (one: number) => ({ ...globe.spotOf(one), w: globe.tallOf(one) * 0.75 });
  const own = hungAt(index);
  const near = (one: number) => {
    const { x, y, w, facing } = hungAt(one);
    return one !== index && facing > SIDEWAYS && Math.abs(x - own.x) < own.w * 7 && Math.abs(y - own.y) < own.w * 1.6 ? [{ x, y, w, image: cards.known(one)?.coverImageId }] : [];
  };
  return besideOf(own, [...(globe.crowd.found?.length ? globe.crowd.found : globe.crowd.all)].flatMap(near));
}
/** One that is seen so much from the side stands no more beside it. */
const SIDEWAYS = 0.4;

function hangingOf(globe: Globe, index: number, card: GameCard): Hanging {
  const { x, y } = globe.spotOf(index);
  const tall = globe.tallOf(index);
  return { image: card.coverImageId ? addressOf(card.coverImageId, "cover_big") : "", left: x - tall * 0.375, top: y - tall / 2, width: tall * 0.75 };
}
