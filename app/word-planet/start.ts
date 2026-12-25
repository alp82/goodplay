import { OTHER_MAP } from "../../core/planet/address.ts";
import { readWordFile, WORD_PLANET } from "../../core/word-planet/address.ts";
import { bring, Refused } from "../planet/bring.ts";
import { besideOf } from "../back/around.ts";
import type { Beside } from "../back/from.ts";
import type { WallGame } from "../routes/planet-words.ts";
import { handOn } from "../planet/steer.ts";
import { Book, type Told } from "./book.ts";
import { cornersGo, cornersOn } from "./corners.ts";
import { type Effects, playLater } from "./effects/later.ts";
import { Hints } from "./hints.ts";
import { hitAt, placeOf } from "./hits.ts";
import { INK_FILES } from "./files.ts";
import { Lens } from "./lens.ts";
import lettersFile from "./letters.json";
import { type Label, Moments } from "./moments.ts";
import { FIRST_PROGRAMS } from "./paint/first-programs.ts";
import { Glass, graphicsOf } from "./paint/glass.ts";
import { Letters, type LettersFile } from "./paint/letters.ts";
import { buildAhead } from "./paint/programs.ts";
import { bringInk, openWorkers } from "./paint/workers.ts";
import type { Ground } from "./newest.ts";
import type { Heard } from "./parts.ts";
import type { Hit, Play, Point } from "./play.ts";
import type { Spot } from "./spot.ts";
import { type Place, Scene } from "./scene.ts";
import { Secrets } from "./secrets.ts";
import { seenOn } from "./seen.ts";
import { LOOK, WHEELS } from "./groups.ts";
import { Shift } from "./shift.ts";
import { Veil } from "./veil.ts";
import { LANDS, ROUND_OF_WORDS, type Word, wordAt } from "./words.ts";

/** A window narrower than this is a phone's. */
const PHONE = 700;
/** The longest step between two pictures, in milliseconds. After a pause nothing jumps. */
const STEP = 50;

export interface Stand extends Ground {
  /** What listens to hands and keys. */
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  plate: HTMLElement;
  /** What shows all spoilers. */
  button: HTMLButtonElement;
  /** Where somebody was, or the words that they asked for. */
  place: Place | null;
  at: string[];
  group: string | null;
  /** Which games may stand there, as an address says it. "" is all of them. */
  among: string;
  /** Pixels at the lower edge that something else needs. */
  bottom: number;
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
export interface Page extends Omit<Heard, "onGame" | "onOpen" | "onOffer"> {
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
  /** Only these games stand there from now on, said as in an address. */
  only(among: string): Promise<void>;
  /** These words stand in the sentence, so they shine. */
  light(addresses: string[]): void;
  resize(bottom: number): void;
  /** Below another page it draws nothing. */
  sleep(isAsleep: boolean): void;
  /** What hangs around a cover, without what a veil hides. */
  beside(hit: Hit): Beside[];
  /** Whether a window of that width would need another one, because a phone has its own. */
  fits(wide: number): boolean;
  leave(): void;
}

/** The same planet for certain games only. */
const bringOnly = async (among: string, map: string) => readWordFile(await (await bring(`${WORD_PLANET}/only?${among}&map=${map}`)).arrayBuffer());

const bookOf = (bytes: ArrayBuffer, map: string, among: { now: string }, onOther: () => void): Book => new Book(readWordFile(bytes), async (words) => {
  const names = words.map((word) => ROUND_OF_WORDS[word]!.address).toSorted().join(",");
  const response = await bring(`${WORD_PLANET}/wall/${names}?map=${map}${among.now && `&${among.now}`}`).catch((error: unknown) => {
    if (error instanceof Refused && error.status === OTHER_MAP) onOther();
    throw error;
  });
  return response.json() as Promise<WallGame[]>;
});

/** What everything shares, and the covers and names that were drawn last. */
function layPlay(glass: Glass, book: Book, element: HTMLElement, bottom: number): { play: Play; shift: Shift; drawn: { hits: Hit[]; labels: Label[] } } {
  const drawn: { hits: Hit[]; labels: Label[] } = { hits: [], labels: [] };
  const moments = new Moments();
  const secrets = new Secrets((game) => book.namesOf(game));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const veil = new Veil({ secrets, moments, glass, calm });
  glass.hiding = veil;
  const shift = new Shift(calm, () => element.clientWidth);
  const play: Play = {
    book, glass, moments, secrets, veil, hints: new Hints(calm, matchMedia("(pointer: coarse)").matches), wide: element.clientWidth, tall: element.clientHeight - bottom, deep: element.clientHeight, isPhone: element.clientWidth < PHONE,
    calm, hasSecret: false, pointer: null, near: null,
    put(game, x, y, full, look) {
      const w = full * shift.of(game, x);
      // Some words have no games at all behind a filter.
      if (!(game >= 0) || w < 1) return;
      glass.put(game, x, y, w, look);
      if ((look?.alpha ?? 1) <= 0.5) return;
      const secret = look?.secret ?? 0;
      drawn.hits.push({ game, x, y, w, turn: look?.turn ?? 0, secret });
      play.hasSecret ||= secret > 0 && x > 0 && x < play.wide && y > 0 && y < play.tall;
    },
    label: (name) => moments.isWatched && name.seen > 0.05 && void drawn.labels.push(name),
    hit: (point) => hitAt(drawn.hits, point),
    raised: (point) => (play.near && hitAt([play.near], point) ? placeOf(play.near, drawn.hits) : null),
    blink: () => void glass.canvas.animate([{ opacity: 0.1 }, { opacity: 1 }], { duration: 190, easing: "ease-out" }),
  };
  return { play, shift, drawn };
}

/** One picture after the other, for as long as somebody can see them. */
class Pictures {
  readonly #draw: (now: number, since: number) => void;
  #frame = 0;
  #last = performance.now();
  constructor(draw: (now: number, since: number) => void) {
    this.#draw = draw;
    this.goOn();
  }
  goOn(): void {
    this.stop();
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#step);
  }
  readonly #step = (now: number): void => {
    this.#frame = requestAnimationFrame(this.#step);
    const since = Math.min(STEP, Math.max(0, now - this.#last));
    this.#last = now;
    this.#draw(now, since);
  };
  sleep(isAsleep: boolean, play: Play): void {
    play.pointer = null;
    if (isAsleep) this.stop();
    else this.goOn();
  }
  stop(): void {
    cancelAnimationFrame(this.#frame);
  }
}

interface Filtered {
  book: Book;
  shift: Shift;
  scene: Scene;
  /** Which games stand there, and which were asked for last. */
  among: { now: string; asked: string };
  map: string;
  onOther: () => void;
}
/** Leaves only the games that a filter gives. Those that go leave first, and then the others come. */
function onlyThose({ book, shift, scene, among, map, onOther }: Filtered): (next: string) => Promise<void> {
  return async (next) => {
    if (among.asked === next && among.now === next) return;
    among.asked = next;
    const only = next ? await bringOnly(next, map).catch((error: unknown) => {
      if (error instanceof Refused && error.status === OTHER_MAP) onOther();
      return undefined;
    }) : null;
    // It didn't come, or somebody has chosen something else since.
    if (only === undefined || among.asked !== next) return;
    const standing = book.only(only);
    shift.begin(book.against(standing).leave, () => {
      const { come } = book.against(standing);
      among.now = next;
      book.takes(standing);
      scene.forget();
      return come;
    });
  };
}

/** Everything of the planet of words that a page doesn't need before somebody looks at it. */
export async function startWords({ element, canvas, plate, button, file, map, place, at, group, among: first, bottom, effects }: Stand, page: Page): Promise<WordPlanet> {
  const letters = lettersFile as unknown as LettersFile;
  // WebKit gets its own side of the graphics card when a page unpacks its first picture. When a planet draws by then, some drivers end the whole page with
  // the next frame, and the pictures of the signs come at such a moment. So one of a single point goes first.
  await createImageBitmap(new ImageData(1, 1));
  const gl = graphicsOf(canvas);
  const workers = openWorkers();
  const [bytes, ink, , left] = await Promise.all([bring(file).then((response) => response.arrayBuffer()), bringInk(workers[0]!, letters, INK_FILES), buildAhead(gl, FIRST_PROGRAMS), first ? bringOnly(first, map).catch(() => null) : null]).catch((error: unknown) => {
    for (const worker of workers) worker.terminate();
    throw error;
  });
  const among = { now: left ? first : "", asked: first };
  const book = bookOf(bytes, map, among, page.onOther);
  if (left) book.takes(book.only(left));
  seenOn(map);
  const { play, shift, drawn } = layPlay(new Glass(gl, { map, games: book.games, letters: new Letters(letters), ink, workers }), book, element, bottom);
  const { moments, veil, secrets, glass } = play;
  glass.covers.onOther = page.onOther;
  const lens = new Lens(play, plate, page.onShow);
  const open = async (hit: Hit) => {
    // The first press lifts the birds, and the next one opens the game.
    if (veil.press(hit)) return;
    const seen = lens.hit?.game === hit.game ? lens.hit : hit;
    const told = book.told(hit.game) ?? (await book.name(hit.game, true));
    if (told) page.onGame(told, seen);
  };
  const scene = new Scene(play, element, {
    ...page,
    onGame: (hit) => void open(hit),
    onOpen: (words) => page.onOpen(words.map(openedOf)),
    onOffer: (words) => page.onOffer(words.map((word) => ({ ...openedOf(word), from: scene.spotOf(word) }))),
  }, { place, at: wordsAt(at), group: LANDS.find(({ name }) => name === group) ?? null, button });
  const stops = [hear(element, { play, scene }), showReach(element), feel(moments), playLater(moments, effects), hearNetwork(book), () => cornersGo(element)];
  const paint = (now: number, since: number) => {
    // Without any room there is nothing to see, and no place for anything.
    if (play.wide === 0 || play.deep === 0 || glass.isLost) return;
    [drawn.hits, drawn.labels, play.hasSecret] = [[], [], false];
    veil.tick(now, since, play);
    shift.tick();
    glass.begin(now);
    scene.draw(now, since);
    lens.draw(scene.meant(), now);
    // A finger is never over anything, so each that it opened keeps its eye.
    if (!play.pointer && !secrets.isAllSeen) for (const hit of drawn.hits) if (hit.w > 90 && hit.game !== lens.hit?.game) veil.corner(hit);
    cornersOn({ element, play, scene }, { hits: drawn.hits, meant: lens.hit });
    if (moments.isWatched) moments.show(scene.sight({ now, since, covers: drawn.hits, meant: lens.hit, labels: drawn.labels }));
    glass.end();
  };
  const pictures = new Pictures(paint);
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
    lift: () => veil.all({ x: play.wide / 2, y: play.tall / 2 }),
    only: onlyThose({ book, shift, scene, among, map, onOther: page.onOther }),
    light: (addresses) => void (scene.lit = wordsAt(addresses)),
    resize(room) {
      [play.wide, play.tall, play.deep] = [element.clientWidth, element.clientHeight - room, element.clientHeight];
    },
    sleep: (isAsleep) => pictures.sleep(isAsleep, play),
    beside: (hit) => besideOf(hit, drawn.hits.filter(({ game, secret }) => game !== hit.game && !secrets.isShut(secret ?? 0, game)).map((one) => ({ ...one, image: book.games.images[one.game] }))),
    fits: (wide) => play.isPhone === wide < PHONE,
    leave() {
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
    if (event.pointerType === "mouse") play.pointer = at;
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
