import type { View } from "./camera.ts";
import type { Globe } from "./globe.ts";
import type { Labels } from "./labels.ts";
import type { Names } from "./names.ts";
import { apart, clamp, type Flight, flightTo, flying, type Hand, headingOf, HIGHEST, middleOf, NARROW, NEAREST, type Room, type Told, wholeFrom } from "./motion.ts";
import { above, closeTo, handOn, pushOf, riseTo, settle, swing, turnBy } from "./steer.ts";
import { under } from "./under.ts";

/** Pixels that a finger may move and still press. */
const STILL = 5;
/** From so high one reads names of regions, and closer than that the cover in the middle is named. */
const CLOSE = 0.62;
/** Milliseconds that the planet turns by itself while nobody touches it. */
const TURNS_FOR = 45_000;
/** How much further away one pixel of the wheel leads. */
const WHEEL = 0.0016;
/** What throws a wheel at the highest point is meant for the page, once it has rested there for so many milliseconds. */
const RESTED = 260;
const RISES_IN = 1_800;
/** Slower than that, in milliseconds for a picture, it only moves when somebody moves it. */
const TOO_SLOW = 55;
/** So long after somebody has steered, in milliseconds, what was found doesn't steer. */
const LEAVES_ALONE = 500;
/** By then everybody is about where they go, and their names can stand there. */
const NAMED_AFTER = 330;
/** Milliseconds in which a change shows for whoever wants no motion. */
const FADES = 200;
/** Seen from the side, a planet's names are read from left to right. */
const UPRIGHT = 0.6;

interface Side {
  lat: number;
  lon: number;
}

/** Flies: turns what hands, wheels and keys do into where one is, and has everything drawn. */
export class Pilot {
  readonly globe: Globe;
  readonly #labels: Labels;
  readonly #names: Names;
  readonly #told: Told;
  readonly #used = new AbortController();
  readonly #isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  readonly #fingers = new Map<number, Hand>();
  readonly #held = new Set<string>();
  readonly #speed = { lat: 0, lon: 0 };
  #room: Room = { top: 0, right: 0, bottom: 0, name: 0 };
  #flight: Flight | null = null;
  /** Where the wheel or a button leads to, and the place that stays below the pointer. */
  #aim: number | null = null;
  #anchor: Hand | null = null;
  #pointer: Hand | null = null;
  #moved = 0;
  #movedAt = 0;
  #spread = 0;
  #hovered = -1;
  #shown = -1;
  #searches = false;
  #steeredAt = -Infinity;
  #namesAt = Infinity;
  /** From which side somebody looked when they found this. It hangs there again when they come back to it. */
  readonly #sides = new WeakMap<readonly number[], Side>();
  #turnsUntil = 0;
  #rises: { since: number; from: number } | null = null;
  #outAt = 0;
  #last = performance.now();
  #pace = 16;
  #frame = 0;
  #isWanted = true;
  #rests = false;

  constructor(globe: Globe, { labels, names }: { labels: Labels; names: Names }, told: Told) {
    this.globe = globe;
    this.#labels = labels;
    this.#names = names;
    this.#told = told;
    globe.album.onCome = () => this.wake();
    for (const faces of globe.faces) faces.onCome = () => this.wake();
    this.#listen(globe.canvas);
    this.#frame = requestAnimationFrame(this.#step);
  }

  get isPhone(): boolean {
    return this.globe.width < NARROW;
  }

  leave(): void {
    this.#used.abort();
    cancelAnimationFrame(this.#frame);
    this.#labels.leave();
    this.#names.leave();
    this.globe.leave();
  }

  /** Something has changed that has to be drawn. */
  wake(): void {
    this.#isWanted = true;
  }

  /** It draws nothing while something else lies above all of it. Whoever reads there and presses a key doesn't mean the planet. */
  rest(rests: boolean): void {
    this.#rests = rests;
    if (rests) this.globe.canvas.blur();
  }

  resize(width: number, height: number, room: Room): void {
    const { globe } = this;
    const isSame = globe.width === width && globe.height === height && Object.entries(room).every(([side, free]) => this.#room[side as keyof Room] === free);
    [globe.width, globe.height, this.#room] = [width, height, room];
    this.wake();
    const { found } = globe.crowd;
    if (!isSame && found?.length) this.find(found);
  }

  /** The planet comes together out of all its covers, and turns until somebody touches it. */
  begin(view: View): void {
    this.globe.view = { ...view };
    Object.assign(this.globe, middleOf(this.globe.width, this.globe.height, this.#room));
    this.#turnsUntil = performance.now() + TURNS_FOR;
    if (this.#isStill) return;
    this.globe.landed = 0;
    this.#rises = { since: performance.now(), from: view.lon };
  }

  /** Is there at once, where somebody left it. */
  resume(view: View): void {
    this.globe.view = { ...view };
    Object.assign(this.globe, middleOf(this.globe.width, this.globe.height, this.#room));
    this.globe.landed = 1;
    this.wake();
  }

  fly(to: View): void {
    this.#stop();
    if (this.#isStill) this.globe.view = to;
    else this.#flight = flightTo(this.globe.view, to, performance.now());
    this.wake();
  }

  viewOf(index: number, high = closeTo(this.globe, this.#room, index)): View {
    return { ...above(this.globe, index), high };
  }

  flyTo(index: number, high?: number): void {
    this.fly(this.viewOf(index, high));
  }

  /** Where what was found hangs, seen from the middle of the planet. */
  get side(): Side | null {
    return this.#sides.get(this.globe.crowd.found ?? []) ?? null;
  }

  /** Everybody goes to where they belong: what was found becomes a planet of its own, and with null all of them go home. `isAtOnce` is for whoever has just come. */
  find(found: readonly number[] | null, { isAtOnce = false, side }: { isAtOnce?: boolean; side?: Side | null } = {}): void {
    const { globe } = this;
    const { width, height, view, crowd } = globe;
    const own = side ?? (found && this.#sides.get(found)) ?? { lat: view.lat, lon: view.lon };
    if (found) this.#sides.set(found, own);
    crowd.send(found, globe, { wide: width - this.#room.right, tall: height - this.#room.top - this.#room.bottom, high: this.whole, ...own }, isAtOnce || this.#isStill);
    this.#searches = found !== null;
    this.#turnsUntil = 0;
    this.#names.show([]);
    this.#namesAt = performance.now() + (isAtOnce ? 0 : NAMED_AFTER);
    if (this.#isStill && !isAtOnce) globe.canvas.animate({ opacity: [0, 1] }, { duration: FADES, easing: "ease-out" });
    this.wake();
  }

  /** Looks at all of what was found, unless somebody is steering. */
  lookThere(isAtOnce = false): void {
    if (this.#fingers.size > 0 || this.#held.size > 0 || performance.now() - this.#steeredAt < LEAVES_ALONE) return;
    const { view, crowd } = this.globe;
    const { whole } = this;
    const isFar = Math.abs(Math.log((this.#flight?.to.high ?? view.high) / whole)) > 0.2;
    const go = (to: View) => (isAtOnce ? this.resume(to) : this.fly(to));
    if (crowd.middle) go({ ...crowd.middle, high: whole });
    else if (isFar || (crowd.found?.length && Math.abs(view.lat) > UPRIGHT)) go({ ...view, lat: clamp(view.lat, -UPRIGHT, UPRIGHT), high: whole });
  }

  zoom(by: number): void {
    const from = this.#aim ?? this.globe.view.high;
    this.#touch();
    this.#told.onSteer();
    [this.#aim, this.#anchor] = [clamp(from * by, NEAREST, HIGHEST), null];
  }

  /** So high that one sees the planet as a ball. */
  get whole(): number {
    return wholeFrom(this.globe, this.#room);
  }

  /** The cover in the middle of what one sees. */
  inMiddle(): number {
    const { globe } = this;
    return under(globe, { x: globe.width * (0.5 + globe.aside), y: globe.height * (0.5 + globe.down) }, 2);
  }

  #touch(): void {
    this.#turnsUntil = 0;
    this.#flight = null;
    this.wake();
  }

  #stop(): void {
    this.#touch();
    this.#aim = null;
    this.#speed.lat = this.#speed.lon = 0;
  }

  #turn(dx: number, dy: number): { lat: number; lon: number } {
    this.#told.onSteer();
    this.#steeredAt = performance.now();
    return turnBy(this.globe, dx, dy);
  }

  /** A small cover comes closer, and one that is large enough to be read opens. */
  press(index: number): void {
    if (index < 0) return;
    if (this.globe.tallOf(index) < (this.isPhone ? 100 : 122)) {
      this.#told.onSteer();
      this.flyTo(index);
    } else this.#told.onOpen(index);
  }

  #listen(canvas: HTMLCanvasElement): void {
    const { signal } = this.#used;
    const place = (event: MouseEvent) => handOn(canvas, event);
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      this.#fingers.set(event.pointerId, place(event));
      this.#stop();
      if (this.#fingers.size === 1) this.#moved = 0;
      this.#spread = apart(this.#fingers);
    }, { signal });
    canvas.addEventListener("pointermove", (event) => this.#push(event, place(event)), { signal });
    for (const end of ["pointerup", "pointercancel"] as const) canvas.addEventListener(end, (event) => this.#letGo(event, place(event)), { signal });
    canvas.addEventListener("pointerleave", () => {
      this.#pointer = null;
      this.wake();
    }, { signal });
    canvas.addEventListener("wheel", (event) => this.#wheel(event, place(event)), { signal, passive: false });
    addEventListener("keydown", (event) => this.#press(event), { signal });
    addEventListener("keyup", ({ key }) => this.#held.delete(key), { signal });
    addEventListener("blur", () => this.#held.clear(), { signal });
  }

  #push(event: PointerEvent, at: Hand): void {
    const before = this.#fingers.get(event.pointerId);
    if (event.pointerType === "mouse") this.#pointer = at;
    this.wake();
    if (!before) return;
    const many = this.#fingers.size;
    this.#fingers.set(event.pointerId, at);
    const [dx, dy] = [(at.x - before.x) / many, (at.y - before.y) / many];
    this.#moved += Math.hypot(dx, dy);
    if (this.#moved < STILL && many === 1) return;
    const now = apart(this.#fingers);
    if (many === 2 && now > this.#spread && this.#told.onSpread(now - this.#spread)) {
      this.#spread = now;
      this.#moved += STILL;
      return;
    }
    const by = this.#turn(dx, dy);
    const since = Math.max(8, event.timeStamp - this.#movedAt);
    this.#movedAt = event.timeStamp;
    this.#speed.lon = this.#speed.lon * 0.6 + (by.lon / since) * 0.4;
    this.#speed.lat = this.#speed.lat * 0.6 + (by.lat / since) * 0.4;
    if (many !== 2) return;
    const [one, other] = [...this.#fingers.values()] as [Hand, Hand];
    if (this.#spread > 0 && now > 0) riseTo(this.globe, this.globe.view.high * (this.#spread / now), { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 });
    this.#spread = now;
    this.#moved += STILL;
  }

  #letGo(event: PointerEvent, at: Hand): void {
    if (!this.#fingers.delete(event.pointerId)) return;
    this.#spread = apart(this.#fingers);
    if (this.#fingers.size > 0) return;
    if (this.#moved >= STILL) this.#told.onSteer();
    // Who holds still before letting go doesn't throw.
    if (event.timeStamp - this.#movedAt > 90) this.#speed.lat = this.#speed.lon = 0;
    if (this.#moved < STILL && event.type === "pointerup") this.press(under(this.globe, at));
  }

  #wheel(event: WheelEvent, at: Hand): void {
    const by = event.ctrlKey ? event.deltaY * 0.01 : event.deltaY * (event.deltaMode === 1 ? 0.05 : WHEEL);
    // What brought the list up takes it down again, and only then comes closer. A pinch on a touchpad says that it is a wheel with Ctrl, and would enlarge the page.
    if (this.#told.isCovered()) {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (by < 0 && this.#told.onSpread(-by / WHEEL)) return;
      this.#told.onSteer();
    }
    // From the highest point it goes on to the list below, as on any page.
    const isOut = by > 0 && this.globe.view.high >= HIGHEST * 0.995 && !event.ctrlKey;
    const goesOn = isOut && event.timeStamp - this.#outAt > RESTED;
    if (!goesOn) this.#outAt = event.timeStamp;
    else this.#outAt = -Infinity;
    if (goesOn) return;
    // Not once the same push has moved the page.
    if (event.cancelable) event.preventDefault();
    const from = this.#aim ?? this.globe.view.high;
    this.#touch();
    this.#aim = clamp(from * Math.exp(clamp(by, -0.5, 0.5)), NEAREST, HIGHEST);
    this.#anchor = at;
  }

  #press(event: KeyboardEvent): void {
    const { target, key } = event;
    // The keys belong to the page once somebody reads on below, or is somewhere else on it.
    const isOurs = target === this.globe.canvas || (target === document.body && scrollY < 8);
    if (!isOurs || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (/^Arrow/.test(key)) {
      this.#touch();
      this.#told.onSteer();
      this.#aim = null;
      this.#held.add(key);
    } else if (key === "+" || key === "=") this.zoom(0.62);
    else if (key === "-") this.zoom(1.6);
    else if (key === "Escape" && this.globe.view.high < HIGHEST * 0.9) this.zoom(3);
    else if (key === "Enter") this.press(this.inMiddle());
    else return;
    this.#pointer = null;
    event.preventDefault();
  }

  readonly #step = (now: number): void => {
    this.#frame = requestAnimationFrame(this.#step);
    const since = Math.min(100, now - this.#last);
    this.#last = now;
    if (this.#rests || this.globe.height < 2) return;
    const moves = [this.#comeTogether(now), this.globe.crowd.step(since), this.#fly(now, since), this.#drift(now, since), this.#settle(since)].some(Boolean);
    const { globe } = this;
    if (!moves && !this.#isWanted && !globe.isAppearing && !globe.album.isWaiting && !globe.faces.some(({ isWaiting }) => isWaiting) && !this.#labels.isMoving && !this.#names.isMoving && now < this.#namesAt) return;
    this.#isWanted = false;
    this.#point();
    globe.heading = headingOf(this.#flight, this.#aim, globe.view);
    globe.draw(now);
    const { crowd } = globe;
    if (now >= this.#namesAt) {
      this.#namesAt = Infinity;
      this.#names.show(crowd.regions(globe.land));
    }
    this.#names.draw(globe, now);
    const strength = crowd.found || crowd.radius < 0.98 ? 0 : clamp((globe.landed - 0.8) * 5, 0, 1);
    this.#labels.draw(globe, { top: this.#room.top + 26, right: this.#room.right, bottom: this.#room.bottom + (this.#shown >= 0 ? 150 : 20) }, strength, now);
  };

  #comeTogether(now: number): boolean {
    if (!this.#rises) return false;
    const { globe } = this;
    globe.landed = clamp((now - this.#rises.since) / RISES_IN, 0, 1);
    if (!this.#flight && this.#turnsUntil > 0) globe.view.lon = this.#rises.from - (1 - globe.landed) ** 3 * 1.6;
    if (globe.landed === 1) this.#rises = null;
    return true;
  }

  #fly(now: number, since: number): boolean {
    const { globe } = this;
    if (this.#flight) {
      const { view, isOver } = flying(this.#flight, now);
      globe.view = view;
      if (isOver) this.#flight = null;
      return true;
    }
    if (this.#aim === null) return false;
    const next = Math.exp(Math.log(globe.view.high) + (Math.log(this.#aim) - Math.log(globe.view.high)) * (1 - Math.exp(-since / 85)));
    riseTo(globe, this.#isStill ? this.#aim : next, this.#anchor);
    if (Math.abs(Math.log(globe.view.high / this.#aim)) < 0.002) this.#aim = null;
    return true;
  }

  /** What the arrow keys do, and the swing after a push. */
  #drift(now: number, since: number): boolean {
    const [speed, held, { view }] = [this.#speed, this.#held, this.globe];
    if (held.size > 0) {
      const by = this.#turn(...pushOf(held, since, this.globe));
      [speed.lon, speed.lat] = [(by.lon / since) * 0.8, (by.lat / since) * 0.8];
      return true;
    }
    if (this.#fingers.size > 0 || this.#flight) return false;
    const turns = now < this.#turnsUntil && !this.#isStill && !this.#rises && !this.#searches;
    if (turns) {
      view.lon += since * 0.00004;
      this.#pace += (since - this.#pace) * 0.1;
      if (this.#pace > TOO_SLOW) this.#turnsUntil = 0;
    }
    if (Math.abs(speed.lon) + Math.abs(speed.lat) < 1e-7) return turns;
    swing(view, speed, since, this.#isStill ? 40 : 420);
    return true;
  }

  /** Everything that goes over slowly from one state to the next. */
  #settle(since: number): boolean {
    const { globe } = this;
    const isFar = globe.view.high > 0.24 && !this.#searches;
    return settle(globe, { ...middleOf(globe.width, globe.height, this.#room), dim: isFar ? 0.9 : 1, isShown: this.#shown >= 0 }, this.#isStill ? Infinity : since);
  }

  /** The cover below the pointer stands out, or the one in the middle when one is close: whoever has no pointer reads its name, too. */
  #point(): void {
    const { globe } = this;
    const pointer = this.#fingers.size === 0 && !this.#flight ? this.#pointer : null;
    const below = pointer ? under(globe, pointer) : -1;
    if (below !== this.#hovered) globe.canvas.style.cursor = below >= 0 ? "pointer" : "grab";
    this.#hovered = below;
    const isClose = globe.view.high < CLOSE || globe.crowd.found?.length === 1;
    const shown = below >= 0 ? below : isClose && globe.landed === 1 ? this.inMiddle() : -1;
    if (shown === this.#shown) return;
    if (this.#shown >= 0) [globe.risen[2], globe.risen[3]] = [this.#shown, globe.risen[1]];
    [globe.risen[0], globe.risen[1]] = [shown, 0];
    this.#shown = shown;
    this.#told.onShow(shown);
    this.wake();
  }
}
