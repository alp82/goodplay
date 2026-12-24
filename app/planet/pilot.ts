import type { View } from "./camera.ts";
import type { Globe } from "./globe.ts";
import { halfOf, nearest, pointOf } from "./ground.ts";
import type { Labels } from "./labels.ts";
import { apart, clamp, closeUp, type Flight, flightTo, flying, type Hand, HIGHEST, middleOf, NARROW, NEAREST, type Room, STEEPEST, tilted, type Told, wholeFrom } from "./motion.ts";

/** Pixels that a finger may move and still press. */
const STILL = 5;
/** From so high one reads names of regions, and closer than that the cover in the middle is named. */
const CLOSE = 0.62;
/** Milliseconds that the planet turns by itself while nobody touches it. */
const TURNS_FOR = 45_000;
/** What throws a wheel at the highest point is meant for the page, once it has rested there for so many milliseconds. */
const RESTED = 260;
const RISES_IN = 1_800;
/** Slower than that, in milliseconds for a picture, it only moves when somebody moves it. */
const TOO_SLOW = 55;

/** Flies: turns what hands, wheels and keys do into where one is, and has everything drawn. */
export class Pilot {
  readonly globe: Globe;
  readonly #labels: Labels;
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
  #least = 0;
  #turnsUntil = 0;
  #rises: { since: number; from: number } | null = null;
  #outAt = 0;
  #last = performance.now();
  #pace = 16;
  #frame = 0;
  #isWanted = true;
  /** Not while something else lies above all of it. */
  isSeen = true;

  constructor(globe: Globe, labels: Labels, told: Told) {
    this.globe = globe;
    this.#labels = labels;
    this.#told = told;
    globe.album.onCome = () => this.wake();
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
    this.globe.leave();
  }

  /** Something has changed that has to be drawn. */
  wake(): void {
    this.#isWanted = true;
  }

  resize(width: number, height: number, room: Room): void {
    [this.globe.width, this.globe.height, this.#room] = [width, height, room];
    this.wake();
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

  viewOf(index: number, high = this.closeTo(index)): View {
    const [x, y, z] = pointOf(this.globe.land, index);
    return { lat: clamp(Math.asin(clamp(y, -1, 1)), -STEEPEST, STEEPEST), lon: Math.atan2(x, z), high };
  }

  flyTo(index: number, high?: number): void {
    this.fly(this.viewOf(index, high));
  }

  /** So high that a cover is as tall as one likes to see it. */
  closeTo(index: number): number {
    return closeUp(halfOf(this.globe.land, index) * 2, this.globe, this.#room).high;
  }

  /** Shows what was found and lets the rest step back. With null everything is as before. */
  find(found: number[] | null, least: number): void {
    this.globe.find(found);
    this.#searches = found !== null;
    this.#least = least;
    if (this.#isStill) [this.globe.searching, this.globe.leastFound] = [found ? 1 : 0, least];
    this.wake();
  }

  zoom(by: number): void {
    const from = this.#aim ?? this.globe.view.high;
    this.#touch();
    [this.#aim, this.#anchor] = [clamp(from * by, NEAREST, HIGHEST), null];
  }

  /** So high that one sees the planet as a ball. */
  get whole(): number {
    return wholeFrom(this.globe, this.#room);
  }

  /** The cover in the middle of what one sees. */
  inMiddle(): number {
    const { globe } = this;
    const ground = globe.ground(globe.width * (0.5 + globe.aside), globe.height * (0.5 + globe.down));
    return ground ? nearest(globe.land, ground) : -1;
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
    const { view, scale } = this.globe;
    const slower = 1 + Math.min(1, view.high) * 0.25;
    const lon = -dx / scale / Math.max(0.3, Math.cos(view.lat)) / slower;
    const lat = dy / scale / slower;
    view.lon += lon;
    view.lat = tilted(view.lat, lat);
    return { lat, lon };
  }

  /** Closer or further away, while the ground below the pointer stays below it. */
  #rise(high: number, at: Hand | null): void {
    const { globe } = this;
    const before = at && globe.ground(at.x, at.y);
    globe.view.high = clamp(high, NEAREST, HIGHEST);
    const after = before && globe.ground(at.x, at.y);
    // At a pole a step to the side is half a turn.
    if (!before || !after || Math.cos(globe.view.lat) < 0.2) return;
    const lon = Math.atan2(before[0], before[2]) - Math.atan2(after[0], after[2]);
    globe.view.lon += Math.atan2(Math.sin(lon), Math.cos(lon));
    globe.view.lat = tilted(globe.view.lat, Math.asin(clamp(before[1], -1, 1)) - Math.asin(clamp(after[1], -1, 1)));
  }

  /** A small cover comes closer, and one that is large enough to be read opens. */
  press(index: number): void {
    if (index < 0) return;
    if (halfOf(this.globe.land, index) * 2 * this.globe.scale < (this.isPhone ? 100 : 122)) this.flyTo(index);
    else this.#told.onOpen(index);
  }

  /** What is below a pixel. Found covers stand in front of all others, and are larger than their place. */
  #under({ x, y }: Hand): number {
    const { globe } = this;
    if (globe.searching > 0.5 && globe.leastFound > 0) {
      let best = { index: -1, away: Infinity };
      for (const index of globe.found) {
        const at = globe.screen(pointOf(globe.land, index), 0.012);
        const tall = globe.tallOf(index) / 2;
        if (at.facing < 0.05 || Math.abs(at.y - y) > tall || Math.abs(at.x - x) > tall * 0.75) continue;
        const away = Math.hypot(at.x - x, at.y - y);
        if (away < best.away) best = { index, away };
      }
      if (best.index >= 0) return best.index;
    }
    const ground = globe.ground(x, y);
    return ground ? nearest(globe.land, ground) : -1;
  }

  #listen(canvas: HTMLCanvasElement): void {
    const { signal } = this.#used;
    const place = ({ clientX, clientY }: { clientX: number; clientY: number }): Hand => {
      const { left, top } = canvas.getBoundingClientRect();
      return { x: clientX - left, y: clientY - top };
    };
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
    const by = this.#turn(dx, dy);
    const since = Math.max(8, event.timeStamp - this.#movedAt);
    this.#movedAt = event.timeStamp;
    this.#speed.lon = this.#speed.lon * 0.6 + (by.lon / since) * 0.4;
    this.#speed.lat = this.#speed.lat * 0.6 + (by.lat / since) * 0.4;
    if (many !== 2) return;
    const now = apart(this.#fingers);
    const [one, other] = [...this.#fingers.values()] as [Hand, Hand];
    if (this.#spread > 0 && now > 0) this.#rise(this.globe.view.high * (this.#spread / now), { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 });
    this.#spread = now;
    this.#moved += STILL;
  }

  #letGo(event: PointerEvent, at: Hand): void {
    if (!this.#fingers.delete(event.pointerId)) return;
    this.#spread = apart(this.#fingers);
    if (this.#fingers.size > 0) return;
    // Who holds still before letting go doesn't throw.
    if (event.timeStamp - this.#movedAt > 90) this.#speed.lat = this.#speed.lon = 0;
    if (this.#moved < STILL && event.type === "pointerup") this.press(this.#under(at));
  }

  #wheel(event: WheelEvent, at: Hand): void {
    const by = event.ctrlKey ? event.deltaY * 0.01 : event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0016);
    // From the highest point it goes on to the list below, as on any page.
    const isOut = by > 0 && this.globe.view.high >= HIGHEST * 0.995 && !event.ctrlKey;
    const goesOn = isOut && event.timeStamp - this.#outAt > RESTED;
    if (!goesOn) this.#outAt = event.timeStamp;
    else this.#outAt = -Infinity;
    if (goesOn) return;
    event.preventDefault();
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
    if (!this.isSeen || this.globe.height < 2) return;
    const moves = [this.#comeTogether(now), this.#fly(now, since), this.#drift(now, since), this.#settle(since)].some(Boolean);
    const { globe } = this;
    if (!moves && !this.#isWanted && !globe.isAppearing && !globe.album.isWaiting && !this.#labels.isMoving) return;
    this.#isWanted = false;
    this.#point();
    globe.heading = this.#heading();
    globe.draw(now);
    const strength = clamp((globe.landed - 0.8) * 5, 0, 1) * (1 - globe.searching * (globe.view.high < 0.7 ? 0 : 1));
    this.#labels.draw(globe, { top: this.#room.top + 26, right: this.#room.right, bottom: this.#room.bottom + (this.#shown >= 0 ? 150 : 20) }, strength, now);
  };

  /** Where a flight ends, as long as that is somewhere else than here. */
  #heading(): View | null {
    if (this.#flight) return this.#flight.to;
    const { view } = this.globe;
    return this.#aim !== null && Math.abs(Math.log(this.#aim / view.high)) > 0.12 ? { ...view, high: this.#aim } : null;
  }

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
    this.#rise(this.#isStill ? this.#aim : next, this.#anchor);
    if (Math.abs(Math.log(globe.view.high / this.#aim)) < 0.002) this.#aim = null;
    return true;
  }

  /** What the arrow keys do, and the swing after a push. */
  #drift(now: number, since: number): boolean {
    const [speed, held, { view }] = [this.#speed, this.#held, this.globe];
    if (held.size > 0) {
      const pace = (since / 1000) * 620;
      const sign = (less: string, more: string) => (held.has(less) ? 1 : 0) - (held.has(more) ? 1 : 0);
      const by = this.#turn(sign("ArrowLeft", "ArrowRight") * pace, sign("ArrowUp", "ArrowDown") * pace);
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
    view.lon += speed.lon * since;
    view.lat = tilted(view.lat, speed.lat * since);
    const slower = Math.exp(-since / (this.#isStill ? 40 : 420));
    speed.lon *= slower;
    speed.lat *= slower;
    return true;
  }

  /** Everything that goes over slowly from one state to the next. */
  #settle(since: number): boolean {
    const { globe } = this;
    const { aside, down } = middleOf(globe.width, globe.height, this.#room);
    const isClose = globe.view.high > 0.24 && !this.#searches;
    let moves = false;
    const toward = (from: number, to: number, pace: number) => {
      const next = this.#isStill || Math.abs(to - from) < 0.0008 ? to : from + (to - from) * (1 - Math.exp(-since / pace));
      if (next !== from) moves = true;
      return next;
    };
    globe.aside = toward(globe.aside, aside, 130);
    globe.down = toward(globe.down, down, 130);
    globe.searching = toward(globe.searching, this.#searches ? 1 : 0, 190);
    globe.leastFound = this.#searches ? this.#least * globe.searching : globe.leastFound;
    globe.dim = toward(globe.dim, isClose ? 0.9 : 1, 160);
    globe.risen[1] = toward(globe.risen[1], this.#shown >= 0 ? 1 : 0, 60);
    globe.risen[3] = toward(globe.risen[3], 0, 70);
    return moves;
  }

  /** The cover below the pointer stands out, or the one in the middle when one is close: whoever has no pointer reads its name, too. */
  #point(): void {
    const { globe } = this;
    const pointer = this.#fingers.size === 0 && !this.#flight ? this.#pointer : null;
    const under = pointer ? this.#under(pointer) : -1;
    if (under !== this.#hovered) globe.canvas.style.cursor = under >= 0 ? "pointer" : "grab";
    this.#hovered = under;
    const shown = under >= 0 ? under : globe.view.high < CLOSE && globe.landed === 1 ? this.inMiddle() : -1;
    if (shown === this.#shown) return;
    if (this.#shown >= 0) [globe.risen[2], globe.risen[3]] = [this.#shown, globe.risen[1]];
    [globe.risen[0], globe.risen[1]] = [shown, 0];
    this.#shown = shown;
    this.#told.onShow(shown);
    this.wake();
  }
}
