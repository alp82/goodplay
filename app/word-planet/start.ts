import { readWordFile } from "../../core/word-planet/address.ts";
import { bring } from "../planet/bring.ts";
import { besideOf } from "../back/around.ts";
import type { Beside } from "../back/from.ts";
import { handOn } from "../planet/steer.ts";
import { Book, type Told } from "./book.ts";
import { choices } from "./choice.ts";
import { cornersGo, cornersOn } from "./corners.ts";
import { type Effects, playLater } from "./effects/later.ts";
import { hearAll, Hints } from "./hints.ts";
import { hitAt, placeOf } from "./hits.ts";
import { INK_FILES } from "./files.ts";
import { Left, type Wanted } from "./left.ts";
import { Lens } from "./lens.ts";
import lettersFile from "./letters.json";
import { type Label, Moments } from "./moments.ts";
import { Arrow } from "./paint/arrow.ts";
import { FIRST_PROGRAMS } from "./paint/first-programs.ts";
import { Glass, graphicsOf } from "./paint/glass.ts";
import { Letters, type LettersFile } from "./paint/letters.ts";
import type { CoverLook } from "./paint/looks.ts";
import { BelowPage } from "./below-page.ts";
import { Landing } from "./landing.ts";
import { buildAhead } from "./paint/programs.ts";
import { bringInk, withWorkers } from "./paint/workers.ts";
import { NearerSign } from "./nearer.ts";
import type { Ground } from "./newest.ts";
import type { Heard } from "./parts.ts";
import { type Hit, overFirstRow, type Play, type Point } from "./play.ts";
import type { Spot } from "./spot.ts";
import type { Place } from "./begins.ts";
import { wakeOnChange } from "./rest.ts";
import { Scene } from "./scene.ts";
import { Pictures } from "./pictures.ts";
import { Secrets } from "./secrets.ts";
import { LOOK, WHEELS } from "./groups.ts";
import { type Drawn, Travel } from "./travel.ts";
import { Veil } from "./veil.ts";
import { LANDS, type Word, wordAt } from "./words.ts";

/** A window narrower than this is a phone's. */
const PHONE = 700;

/** What the line covers at the lower edge, in pixels. */
interface Below {
  /** As much as everything keeps free for it, which is one row of it. */
  bottom: number;
  /** As far up as it reaches now. */
  line: number;
}
export interface Stand extends Ground, Below {
  /** What listens to hands and keys. */
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  plate: HTMLElement;
  /** What shows all spoilers. */
  button: HTMLButtonElement;
  /** What rolls a wall to the left and to the right. */
  arrows: readonly [left: HTMLButtonElement, right: HTMLButtonElement];
  /** Where somebody was, or the words that they asked for. */
  place: Place | null;
  at: string[];
  group: string | null;
  /** Which games may stand there. */
  wanted: Wanted;
  effects: Effects;
}
/** A word that is open or a moon, in its own words and color. */
export interface Opened {
  key: string;
  slug: string;
  text: string;
  color: string;
}
/** One that could become the sentence, with the place on the planet that it comes from. */
export interface Offer extends Opened {
  from: Point & { size: number };
}
export interface Page extends Omit<Heard, "onSteer" | "onGame" | "onOpen" | "onOffer"> {
  onOpen(words: Opened[]): void;
  onOffer(words: Offer[]): void;
  onShow(game: Told | null): void;
  onGame(game: Told, hit: Hit): void;
  /** The server numbers the games in another way by now, so this planet gets no more names and covers. */
  onOther(): void;
}
export interface WordPlanet {
  readonly place: Place;
  /** What stands before somebody: the words that are open, or a group, or all of it. */
  readonly called: string;
  moments: Moments;
  /** Opens the tower of a word, or the wall of what several have in common. */
  show(addresses: string[]): void;
  /** Goes to the words of a group. */
  showGroup(name: string): void;
  /** One level nearer or further. */
  step(by: 1 | -1): void;
  /** Leaves the word that is open. */
  goOut(): void;
  /** Back to what whoever comes sees first. */
  startOver(): void;
  /** Shows all that is hidden, or hides it again. */
  lift(): void;
  /** Only these games stand there from now on. */
  only(wanted: Wanted): Promise<void>;
  /** These words stand in the sentence, so they shine. */
  light(addresses: string[]): void;
  resize(line: Below): void;
  /** Below another page it draws nothing. */
  sleep(isAsleep: boolean): void;
  /** What hangs around a cover, without what a veil hides. */
  beside(hit: Hit): Beside[];
  /** Whether a window of that width would need another one, because a phone has its own. */
  fits(wide: number): boolean;
  leave(): void;
}

/** The covers and names that were drawn last. */
interface Last {
  hits: Hit[];
  labels: Label[];
}
/** What everything shares, and what was drawn last. */
function layPlay(glass: Glass, book: Book, element: HTMLElement, { bottom, line }: Below): { play: Play; drawn: Last; nearer: NearerSign } {
  const drawn: Last = { hits: [], labels: [] };
  const moments = new Moments();
  const secrets = new Secrets((game) => book.namesOf(game));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const veil = new Veil({ secrets, moments, glass, calm });
  glass.hiding = veil;
  const travel = new Travel(calm);
  const [tall, free] = [element.clientHeight - bottom, element.clientHeight - line];
  const lies = (game: number, { x, y, size: w, turn }: Drawn, look?: CoverLook) => {
    glass.put(game, x, y, w, look);
    if ((look?.alpha ?? 1) <= 0.5) return;
    const secret = look?.secret ?? 0;
    drawn.hits.push({ game, x, y, w, turn, secret });
    play.hasSecret ||= secret > 0 && x > 0 && x < play.wide && y > 0 && y < play.tall;
  };
  const landing = new Landing(lies, element.clientWidth < PHONE);
  const hangs = (game: number, at: Drawn, look?: CoverLook) => (landing.isOn ? landing.takes(game, at, look ?? {}) : lies(game, at, look));
  const play: Play = {
    book, glass, moments, secrets, veil, hints: new Hints(matchMedia("(pointer: coarse)").matches), arrow: new Arrow(glass), wide: element.clientWidth, tall, deep: element.clientHeight, free, over: overFirstRow({ tall, free }), isPhone: element.clientWidth < PHONE,
    calm, hasSecret: false, pointer: null, near: null,
    travel, landing,
    put(game, x, y, w, look) {
      if (!(game >= 0) || w < 1) return;
      const word = look?.word;
      if (word === undefined) return hangs(game, { x, y, size: w, turn: look?.turn ?? 0 }, look);
      travel.draw({ key: `c${word} ${game}`, word }, { x, y, size: w, turn: look?.turn ?? 0 }, (at, alpha) => hangs(game, at, alpha === 1 && at.turn === (look?.turn ?? 0) ? look : { ...look, turn: at.turn, alpha: alpha * (look?.alpha ?? 1) }));
    },
    say: (known, text, { x, y, size }, look) => travel.draw(known, { x, y, size, turn: look.turn ?? 0 }, (at, alpha) => glass.say(text, at.x, at.y, at.size, alpha === 1 && at.turn === (look.turn ?? 0) ? look : { ...look, turn: at.turn, alpha: alpha * (look.alpha ?? 1) })),
    label: (name) => moments.isWatched && name.seen > 0.05 && void drawn.labels.push(name),
    hit: (point) => hitAt(drawn.hits, point),
    raised: (point) => (play.near && hitAt([play.near], point) ? placeOf(play.near, drawn.hits) : null),
    blink: () => void glass.canvas.animate([{ opacity: 0.1 }, { opacity: 1 }], { duration: 190, easing: "ease-out" }),
  };
  return { play, drawn, nearer: new NearerSign(element, play) };
}

interface Painted {
  element: HTMLElement;
  play: Play;
  scene: Scene;
  drawn: Last;
  nearer: NearerSign;
  lens: Lens;
}
/** Draws one picture of everything. `isUnseen`: everything finds its place and the covers come, and nothing is painted. */
function paints({ element, play, scene, drawn, nearer, lens }: Painted): (now: number, since: number, isUnseen?: boolean) => void {
  const { moments, veil, secrets, glass, landing } = play;
  return (now, since, isUnseen = false) => {
    // Without any room there is nothing to see, and no place for anything.
    if (play.wide === 0 || play.deep === 0 || glass.isLost) return;
    [glass.isUnseen, glass.keepsSize] = [isUnseen, isUnseen || landing.isOn];
    [drawn.hits, drawn.labels, play.hasSecret] = [[], [], false];
    veil.tick(now, since, play);
    play.travel.tick(performance.now(), () => scene.change.look);
    glass.begin(now);
    scene.draw(now, since);
    landing.end();
    if (isUnseen) return glass.end();
    nearer.put(since, scene.change);
    // What is still on its way comes no closer for anybody.
    lens.draw(landing.isOn ? null : scene.meant(), now, scene.passesCovers);
    // A finger is never over anything, so each that it opened keeps its eye.
    if (!play.pointer && !secrets.isAllSeen) for (const hit of drawn.hits) if (hit.w > 90 && hit.game !== lens.hit?.game) veil.corner(hit);
    cornersOn({ element, play, scene }, { hits: drawn.hits, meant: lens.hit });
    if (moments.isWatched) moments.show(scene.sight({ now, since, covers: drawn.hits, meant: lens.hit, labels: drawn.labels }));
    glass.end();
    if (play.travel.ends(scene.change.turns) && play.calm) play.blink();
  };
}

/** Everything of the planet of words that a page doesn't need before somebody looks at it. */
export async function startWords(stand: Stand, page: Page): Promise<WordPlanet> {
  // WebKit gets its own side of the graphics card when a page unpacks its first picture. When a planet draws by then, some drivers end the whole page with
  // the next frame, and the pictures of the signs come at such a moment. So one of a single point goes first.
  (await createImageBitmap(new ImageData(1, 1))).close();
  const gl = graphicsOf(stand.canvas);
  return withWorkers(gl, (workers) => buildWords(stand, page, gl, workers));
}

async function buildWords({ element, plate, button, arrows, file, map, place, at, group, wanted: first, bottom, line, effects }: Stand, page: Page, gl: WebGL2RenderingContext, workers: Worker[]): Promise<WordPlanet> {
  const letters = lettersFile as unknown as LettersFile;
  const left = new Left({ element, map, onOther: page.onOther });
  const [bytes, ink, , answer] = await Promise.all([bring(file).then((response) => response.arrayBuffer()), bringInk(workers[0]!, letters, INK_FILES), buildAhead(gl, FIRST_PROGRAMS), left.first(first)]);
  const book = left.begins(first, answer, new Book(readWordFile(bytes), left.wall));
  const { play, drawn, nearer } = layPlay(new Glass(gl, { map, games: book.games, letters: new Letters(letters), ink, workers }), book, element, { bottom, line });
  const { moments, veil, secrets, glass, landing } = play;
  const lens = new Lens(play, plate, (game) => page.onShow(game && (scene.isAtWall ? game : { ...game, hint: null })));
  const choice = choices(book, (game, hit) => {
    if (!element.isConnected) return;
    below.opens(hit);
    page.onGame(game, hit);
  });
  const scene = new Scene(play, element, {
    ...page,
    onSteer() {
      choice.cancel();
      pictures.wake();
    },
    onGame(hit) {
      // The first press lifts the birds, and the next one opens the game.
      if (!veil.press(hit)) void choice.open(lens.hit?.game === hit.game ? lens.hit : hit);
    },
    onOpen: (words) => page.onOpen(words.map(openedOf)),
    onOffer: (words) => page.onOffer(words.map((word) => ({ ...openedOf(word), from: scene.spotOf(word) }))),
  }, { place, at: wordsAt(at), group: LANDS.find(({ name }) => name === group) ?? null, button, arrows });
  const pictures = new Pictures(paints({ element, play, scene, drawn, nearer, lens }), play.calm ? scene.rests : undefined);
  const stops = [hear(element, { play, scene }), showReach(element), feel(moments), playLater(moments, effects, pictures.wake), hearNetwork(book), hearAll(play.hints), () => cornersGo(element), () => nearer.leave()];
  if (play.calm) stops.push(wakeOnChange(element, play, pictures));
  const below = new BelowPage({ element, play, scene, pictures, landing, hits: () => drawn.hits });
  left.shows({ play, book, change: scene.change }, answer);
  return {
    moments,
    get place() {
      return scene.place;
    },
    get called() {
      return scene.called();
    },
    show(addresses) {
      const words = wordsAt(addresses);
      if (words.length > 0) scene.show(words);
    },
    showGroup(name) {
      const land = LANDS.find((one) => one.name === name);
      if (land) scene.showGroup(land);
    },
    step: (by) => scene.step(by),
    goOut: () => scene.goOut(),
    startOver: () => scene.startOver(),
    lift() {
      pictures.wake();
      veil.all({ x: play.wide / 2, y: play.tall / 2 });
    },
    only: left.only,
    light(addresses) {
      pictures.wake();
      scene.change.lit = wordsAt(addresses);
    },
    resize({ bottom: room, line: high }) {
      pictures.wake();
      const [wide, deep] = [element.clientWidth, element.clientHeight];
      [play.wide, play.tall, play.deep, play.free] = [wide, deep - room, deep, deep - high];
      [glass.wide, glass.tall] = [wide, deep];
    },
    sleep(isAsleep) {
      choice.sleep(isAsleep);
      below.sleep(isAsleep);
    },
    beside: (hit) => besideOf(hit, drawn.hits.filter(({ game, secret }) => game !== hit.game && !secrets.isShut(secret ?? 0, game)).map((one) => ({ ...one, image: book.games.images[one.game] }))),
    fits: (wide) => play.isPhone === wide < PHONE,
    leave() {
      choice.sleep(true);
      below.leave();
      pictures.stop();
      for (const stop of stops) stop();
      scene.leave();
      glass.leave();
    },
  };
}

const wordsAt = (addresses: string[]): Word[] => addresses.flatMap((address) => wordAt(address) ?? []);
const openedOf = ({ address, slug, text, area }: Word): Opened => ({ key: address, slug, text, color: LOOK[area].color });

/** Whoever comes to the planet with Tab sees that they are on it. From the first arrow on the word that is lit says where they are. */
function showReach(element: HTMLElement): () => void {
  const comes = ({ key, target }: KeyboardEvent) => void (key === "Tab" && target === element && element.setAttribute("data-reached", ""));
  const goes = () => element.removeAttribute("data-reached");
  const others = ["keydown", "pointerdown", "wheel", "blur"];
  element.addEventListener("keyup", comes);
  for (const what of others) element.addEventListener(what, goes, { passive: true });
  return () => {
    element.removeEventListener("keyup", comes);
    for (const what of others) element.removeEventListener(what, goes);
  };
}

/** What didn't come is asked for again as soon as there is a network. */
function hearNetwork(book: Book): () => void {
  const back = () => book.tryAgain();
  addEventListener("online", back);
  return () => removeEventListener("online", back);
}

/** A phone tells the finger what it turned, where it can. */
function feel(moments: Moments): () => void {
  if (!("vibrate" in navigator) || !matchMedia("(pointer: coarse)").matches) return () => {};
  let last = 0;
  return moments.hear(({ what }) => {
    if ((what !== "notch" && what !== "rested") || performance.now() - last < 45) return;
    last = performance.now();
    navigator.vibrate(4);
  });
}

/** Leads mouse, fingers and the wheel to the planet. */
function hear(element: HTMLElement, { play, scene }: { play: Play; scene: Scene }): () => void {
  const fingers = new Map<number, { from: Point; at: Point; hasMoved: boolean }>();
  /** How far two fingers are apart, or null while there is only one. */
  let pair: number | null = null;
  const place = (event: MouseEvent): Point => handOn(element, event);
  const apart = () => {
    const [a, b] = [...fingers.values()].map(({ at }) => at) as [Point, Point];
    return { far: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), around: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    element.setPointerCapture(event.pointerId);
    element.focus({ preventScroll: true });
    const at = place(event);
    fingers.set(event.pointerId, { from: at, at, hasMoved: false });
    // A finger is over nothing once it has left, whatever a mouse did before it.
    play.pointer = event.pointerType === "mouse" ? at : null;
    play.veil.point(at, event.pointerType !== "mouse");
    if (fingers.size === 1) return scene.down(at, event);
    if (fingers.size !== 2) return;
    // The first finger wasn't there to turn or to press.
    scene.up(at, event, false);
    pair = apart().far;
    scene.pinched(true);
  };
  const move = (event: PointerEvent) => {
    const at = place(event);
    if (event.pointerType === "mouse") play.pointer = at;
    const finger = fingers.get(event.pointerId);
    if (finger || event.pointerType === "mouse") play.veil.point(at, event.pointerType !== "mouse");
    if (finger) {
      finger.at = at;
      finger.hasMoved ||= Math.hypot(at.x - finger.from.x, at.y - finger.from.y) > 6;
    }
    if (pair === null) return scene.move(at, event);
    if (fingers.size < 2) return;
    const { far, around } = apart();
    scene.pinch(far / pair, around);
    pair = far;
  };
  const up = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    fingers.delete(event.pointerId);
    if (event.pointerType !== "mouse") play.veil.point(null);
    if (pair === null) return scene.up(place(event), event, !finger.hasMoved && event.type !== "pointercancel");
    if (fingers.size === 1) scene.pinched(false);
    if (fingers.size === 0) pair = null;
  };
  const away = () => {
    play.pointer = null;
    play.veil.point(null);
    scene.left();
  };
  const wheel = (event: WheelEvent) => {
    if (event.cancelable) event.preventDefault();
    element.focus({ preventScroll: true });
    scene.wheel(event, place(event));
  };
  const focused = ({ type }: FocusEvent) => scene.focused(type === "focus" && element.matches(":focus-visible"));
  const all = { focus: focused, blur: focused, pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, pointerleave: away, wheel };
  for (const [what, then] of Object.entries(all)) element.addEventListener(what, then as (event: Event) => void, { passive: false });
  return () => {
    for (const [what, then] of Object.entries(all)) element.removeEventListener(what, then as (event: Event) => void);
  };
}

/** Where a planet begins: where somebody was, or at what the address names. `staysOpen`: a word that is open there stays so, also when the address doesn't name it yet. */
export function standAt(spot: Spot | null, { search, at, group, staysOpen }: { search: string; at: string[]; group: string | null; staysOpen: boolean }) {
  const isSame = spot?.search === search;
  const place = spot && (isSame || (at.length === 0 && group === null)) ? spot.place : null;
  if (place && at.length === 0 && !staysOpen) {
    place.z = Math.min(place.z, WHEELS);
    place.sky.open = [];
  }
  return { place, at: isSame ? [] : at, group: isSame ? null : group };
}
