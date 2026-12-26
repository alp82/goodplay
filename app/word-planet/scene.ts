import { isAtSigns } from "../corners/held.ts";
import { Ahead } from "./ahead.ts";
import { Approach } from "./approach.ts";
import { type Asked, beginsAt, middleOf, type Place, START } from "./begins.ts";
import { OPEN, WALL, WHEELS } from "./groups.ts";
import { Arrows } from "./arrows.ts";
import { drawWorld } from "./ground.ts";
import { Hand } from "./hand.ts";
import { Keying } from "./keying.ts";
import type { Around } from "./landing.ts";
import { lightLanes } from "./lanes.ts";
import { Sky } from "./moons/sky.ts";
import type { Sight } from "./moments.ts";
import { Night } from "./night.ts";
import { THERE } from "./paint/glass.ts";
import type { Heard, Parts } from "./parts.ts";
import { Thumb } from "./phone/thumb.ts";
import { DiePlace } from "./place-die.ts";
import { type Hit, type Play, type Point } from "./play.ts";
import { Round } from "./round.ts";
import { Side } from "./side.ts";
import { Change } from "./change.ts";
import { calledBy, type Drawn, sightOf } from "./sight.ts";
import { Spin } from "./spin.ts";
import { SpoilerEye } from "./spoiler-eye.ts";
import { turnTo } from "./turn-to.ts";
import { Turning } from "./turning.ts";
import { Turns } from "./turns.ts";
import { Walls } from "./walls.ts";
import { waysOf } from "./ways.ts";
import { type Land, type Word, wordAt } from "./words.ts";

/** So long a mouse has to lie still until somebody is taken to look and not to do, in milliseconds. */
const REST = 700;
/** How much of a round the whole planet turns by itself in a millisecond. */
const TURNS = 0.0000078;
/** On a phone the wall of a moon counts as this level, which is that of an open word. */
const MOON_LEVEL = 3;

const keyOf = (words: Word[]): string => words.map(({ at }) => at).join();

/** The planet of words with its sky, and everything that hands can do to them. */
export class Scene {
  readonly #parts: Parts;
  readonly #ahead = new Ahead();
  readonly #hand: Hand;
  /** On a phone, on the marks at its edge. */
  readonly #thumb: Thumb | null;
  readonly #keying: Keying;
  readonly #turning: Turning;
  readonly #turns = new Turns();
  readonly #eye: SpoilerEye;
  /** Not on a phone: a thumb rolls the wall there, and has no room for them. */
  readonly #arrows: Arrows | null;
  readonly #diePlace = new DiePlace();
  #isPinching = false;
  /** Nobody has touched it yet, so it turns by itself. */
  #isIdle = false;
  #wasMoving = false;
  /** When a mouse was last moved. */
  #movedAt = 0;
  readonly #night = new Night();
  /** What the line leaves. */
  readonly change: Change;
  /** What the page and whoever listens know already. */
  readonly #said = { open: "", offer: "", text: "", level: -1 };

  constructor(play: Play, element: HTMLElement, heard: Heard, { place, at, group, button, arrows }: Asked & { button: HTMLButtonElement; arrows: readonly [HTMLButtonElement, HTMLButtonElement] }) {
    const { word, from } = beginsAt({ place, at, group }, play.isPhone);
    const side = play.isPhone ? new Side(play) : null;
    const round = side ?? new Round(play);
    // In the columns the middle of a group stands before one, and on a phone its first word.
    const first = group ? round.blocks[round.landAt[round.inLand(group)]!]!.land : null;
    round.wheel.put(first ? (side ? side.first(first) : middleOf(first)) : round.placeOf(word));
    round.settle(round.at(0));
    const [spin, walls] = [new Spin(play, round), new Walls(play, round)];
    const isNew = at.length === 0 && !place && !group;
    const approach = new Approach({ play, round, side, spin, walls }, from);
    const sky = new Sky(play, round, approach.give);
    this.#parts = { play, heard, round, side, spin, walls, approach, sky };
    round.settle(round.at(from));
    if (place) sky.put(place.sky);
    if (at.length > 1) sky.begin(at);
    this.#isIdle = isNew;
    if (place && place.z > OPEN && at.length === 0) walls.of(round.center).wheel.put(Math.round(place.rolled));
    play.moments.hear((moment) => {
      if (moment.what === "landed" && moment.word !== undefined && approach.zoom.to > 2 && approach.zoom.to <= OPEN) round.point(moment.word, performance.now());
    });
    this.#eye = new SpoilerEye(play, button);
    this.#arrows = side ? null : new Arrows(this.#parts, arrows, () => this.#steers());
    this.#turning = new Turning(this.#parts);
    this.change = new Change(this.#parts, this.#turning, this.#ahead);
    this.#thumb = side && new Thumb(this.#parts, side);
    this.#hand = new Hand(this.#parts, this.#turning, this.#thumb);
    this.#keying = new Keying(element, { parts: this.#parts, turning: this.#turning, onTouch: () => this.#touched(), isBusy: () => this.#hand.isHeld });
  }
  get place(): Place {
    const { round, side, approach, walls, sky } = this.#parts;
    // On a phone a hint or the way to a word may have many words in the middle.
    const at = side ? round.goal : round.center;
    return { word: round.words[at]!.address, z: approach.zoom.to, rolled: at === round.center ? walls.center.wheel.at : 0, sky: sky.kept };
  }
  readonly called = (): string => calledBy(this.#parts, this.#isOpen);
  /** Opens the tower of a word, or the wall of what several have in common, from wherever one is. */
  show(words: Word[]): void {
    const { sky } = this.#parts;
    this.#wakes();
    if (words.length > 1) return sky.show(words);
    if (sky.opened.isIn) sky.opened.close();
    this.change.visits(words[0]!);
  }
  /** Goes to the columns of a group. */
  showGroup(land: Land): void {
    this.#wakes();
    if (this.#parts.sky.opened.isIn) this.#parts.sky.opened.close();
    this.#parts.approach.toColumns(this.#parts.round.inLand(land));
  }
  /** From a word that is open to the wheels, as when somebody goes back to where nothing was open. */
  goOut(): void {
    const { sky, approach } = this.#parts;
    if (!sky.opened.isIn && approach.zoom.to < OPEN) return;
    this.#wakes();
    if (sky.opened.isIn) sky.opened.close();
    if (approach.zoom.to >= OPEN) approach.leaves();
  }
  /** Back to where everybody begins, with nothing open and nothing in the sky. */
  startOver(): void {
    const { sky, approach, round } = this.#parts;
    this.#touched();
    sky.clear();
    approach.startOver(round.placeOf(wordAt(START)?.at ?? 0), performance.now());
    this.#isIdle = true;
  }
  /** One level nearer or further, for whoever asks from outside of it. */
  step(by: 1 | -1): void {
    this.#touched();
    if (by > 0) this.#keying.asks(1, false, performance.now());
    else if (!this.#parts.sky.back()) this.#parts.approach.back(performance.now());
  }

  /** From now on it does nothing by itself. */
  #wakes(): void {
    this.#parts.heard.onSteer();
    this.#isIdle = false;
    this.#parts.play.hints.touch(performance.now());
  }
  /** Somebody steers it. Where an address leads it, the list may stay above it. */
  #touched(): void {
    this.#arrows?.drops();
    this.change.wants = null;
    this.#wakes();
  }
  /** Somebody presses an arrow of the wall. */
  #steers(): void {
    const { approach, spin } = this.#parts;
    this.#wakes();
    this.#keying.isOn = false;
    approach.moved(null);
    spin.stop(performance.now(), false);
  }
  focused(isByKey: boolean): void {
    this.#keying.isOn = isByKey;
  }

  // --- The mouse wheel, a trackpad and two fingers.
  wheel(event: WheelEvent, at: Point): void {
    const { approach, sky } = this.#parts;
    const { zoom } = approach;
    const asked = this.#turns.read(event);
    const now = event.timeStamp;
    this.#touched();
    this.#keying.isOn = false;
    if (!asked) return;
    if (asked.what === "side") return this.#turning.swipe(asked.by, at.y < this.#horizon(at.x) || sky.opened.hasHand, now);
    if (asked.what === "pinch") return this.pinch(asked.by, at);
    if (asked.what === "step") {
      const gap = now - this.#stepped;
      this.#stepped = now;
      if (!sky.asks(asked.by, { isOn: asked.isOn, at, now, gap })) approach.asks(asked.by, asked.isOn, at, now);
      return;
    }
    if (sky.opened.hasHand) return;
    const isGoing = zoom.isAway && Math.sign(zoom.to - zoom.at) === Math.sign(asked.by);
    if (!isGoing && !(asked.by > 0 && zoom.isLast)) zoom.lean(asked.by);
  }
  #stepped = -9999;
  pinch(by: number, around: Point): void {
    this.#touched();
    this.#keying.isOn = false;
    if (!this.#parts.sky.pinch(by)) this.#parts.approach.pinch(by, around);
  }
  pinched(isBegin: boolean): void {
    this.#isPinching = isBegin;
    if (isBegin) return;
    if (this.#parts.sky.opened.hasHand) this.#parts.sky.opened.way.rest();
    else this.#parts.approach.pinched(performance.now());
  }

  // --- A pointer.
  down(at: Point, event: PointerEvent): void {
    this.#touched();
    this.#keying.isOn = false;
    this.#hand.down(at, event);
  }
  move(at: Point, event: PointerEvent): void {
    if (!this.#hand.isHeld) this.#keying.isOn = false;
    this.#movedAt = performance.now();
    this.#hand.move(at, event);
  }
  up(at: Point, event: PointerEvent, wasTap: boolean): void {
    this.#hand.up(at, event, wasTap);
  }
  left(): void {
    this.#hand.left();
  }
  /** What effects see of this picture. */
  sight(drawn: Omit<Drawn, "isHeld">): Sight {
    return sightOf(this.#parts, { ...drawn, isHeld: this.#hand.isHeld || this.#isPinching });
  }
  /** The cover that is meant and comes closer, under a mouse or for the keys. */
  meant(): Hit | null {
    const { play, approach: { zoom }, spin, sky } = this.#parts;
    const { way } = sky.opened;
    if (play.hints.speaks || spin.isOnWay) return null;
    const isStill = !zoom.isMoving && !spin.isRunning && !this.#hand.isHeld && !(sky.opened.hasHand && way.isMoving);
    if (this.#keying.isOn) return isStill || zoom.at > this.#keying.nearWall || sky.opened.isIn ? this.#keying.lit : null;
    return isStill ? this.#hand.meant() : null;
  }

  /** Turns the wall at once, until what hangs at `from` is as near to `to` as it gets, and says where it hangs then. */
  turnsTo = (from: Hit, to: Point): Point => turnTo(this.#parts, from, to);
  /** The planet before its wall, as large as it stands there. */
  around = (): Around => this.#parts.round.at(WALL);
  /** So near that a press on a cover opens its game. */
  get isNear(): boolean {
    return this.#parts.approach.zoom.at > OPEN - 0.25 || this.#parts.sky.opened.hasHand;
  }
  /** The keys lead, and the mouse waits. */
  get isByKeys(): boolean {
    return this.#keying.isOn;
  }
  /** A key may carry several covers past the light before the last one settles. */
  get passesCovers(): boolean {
    const { approach, walls, sky: { opened } } = this.#parts;
    return this.isByKeys && (approach.zoom.isMoving || (opened.isIn ? opened.wall.wheel : walls.center.wheel).isRunning);
  }
  /** Whether the ground lies over that place. On a phone the covers of a tower lie on it. */
  isBelowGround({ x, y }: Point): boolean {
    return (!this.#parts.side || this.#parts.approach.zoom.at > WALL - 0.6 || this.#parts.sky.opened.m > 1.4) && y > this.#horizon(x);
  }

  /** On a phone the covers of a wall go on behind the menu. */
  isUnderMenu(y: number): boolean {
    return y < (this.#parts.side?.ceil ?? 0);
  }

  // --- Drawing.
  /** How high the edge stands there. */
  #horizon(x: number): number {
    const { x: cx, y, r } = this.#parts.round.look;
    return y - Math.sqrt(Math.max(0, r ** 2 - (x - cx) ** 2));
  }
  draw(now: number, since: number): void {
    const { play, spin, sky } = this.#parts;
    const { glass, landing } = play;
    landing.begin(since);
    this.#moves(now, since);
    sky.settle(now, since);
    this.#night.falls(this.#parts, since, this.change.stars);
    this.#ground(now, since);
    sky.draw(now, since, { to: this.#parts.approach.zoom.to, isRolling: spin.isRunning });
    this.#keying.finds();
    this.#diePlace.put(this.#parts, since);
    glass.comes = landing.part("die");
    this.#eye.draw(this.#parts, now, since);
    spin.die.draw(play.pointer, play.calm);
    glass.comes = landing.part("arrows");
    this.#arrows?.draw(since);
    glass.comes = THERE;
    const dark = spin.dark(now);
    if (dark > 0) glass.shape(play.wide / 2, play.deep / 2, play.wide + 20, play.deep + 20, { color: [0.0902, 0.0667, 0.1216], alpha: dark });
    if (!landing.isOn) play.hints.draw(spin.light, now);
    this.#tells();
  }
  /** Nothing moves here, and nobody is busy anywhere on the page. */
  #isStill(now: number): boolean {
    const { round: { wheel }, approach: { zoom }, spin, sky: { opened } } = this.#parts;
    const isQuiet = !this.#hand.isHeld && !this.#arrows?.isHeld && !this.#isPinching && now - this.#movedAt > REST;
    const moves = zoom.isMoving || spin.isRunning || wheel.isRunning || (opened.is && (opened.way.isMoving || opened.wall.wheel.isRunning));
    return isQuiet && !moves && !isAtSigns() && !(document.activeElement instanceof HTMLInputElement);
  }

  /** Everything goes on by one picture. */
  #moves(now: number, since: number): void {
    const { play, round, approach, spin, sky } = this.#parts;
    const { zoom } = approach;
    const isTurning = this.#keying.tick(now, since);
    play.hints.tick(now, since, this.#isStill(now), () => waysOf(this.#parts, (by) => (approach.lean = by)));
    approach.tick(now, since, this.#isPinching);
    sky.tick(now, since, this.#isPinching);
    spin.light.begin();
    const isMoving = zoom.isMoving || (sky.opened.is && sky.opened.way.isMoving);
    if (this.#wasMoving && !isMoving) this.#rests(now);
    this.#wasMoving = isMoving;
    round.give = sky.opened.is ? 0 : approach.give.at;
    this.#thumb?.tick(now, since);
    round.settle(sky.look(round.at(Math.max(0, zoom.at + approach.lean))));
    if (zoom.isMoving) round.keep();
    else if (round.isHolding) round.stops(now);
    if (zoom.isMoving && !round.isHolding) this.#hand.follows(now);
    if (this.#isIdle && zoom.at === 0 && !play.calm && !play.hints.speaks) round.wheel.put(round.wheel.at + since * TURNS * round.n);
    // A key that is held runs on where a drag would, and leads out of the open tower as one does.
    if (isTurning) {
      this.#arrows?.drops();
      if (this.#turning.isOnWheels) this.#turning.lowers(now);
    }
    this.#rolls(now, since);
  }
  /** What lies under a mouse now, after the way there. */
  #rests(now: number): void {
    const { pointer } = this.#parts.play;
    if (pointer && !this.#hand.isHeld && !this.#keying.isOn) this.#hand.hover(pointer, now);
  }
  #rolls(now: number, since: number): void {
    const { play, round, approach: { zoom }, spin, walls, sky } = this.#parts;
    const before = Math.round(round.wheel.at);
    round.wheel.tick(now);
    spin.tick(now, since, zoom.to === WALL);
    this.#turning.tick(now);
    this.#arrows?.tick();
    const passed = Math.round(round.wheel.at);
    if (passed !== before && zoom.at > 4.6 && !zoom.isMoving) play.moments.tell({ what: "notch", at: round.edge, ring: 0 });
    round.sees();
    round.tick();
    round.follows(since);
    // Nobody is on the way anywhere while it turns by itself.
    if (!this.#isIdle || this.#ahead.isNew) this.#ahead.look(round);
    const isSlow = !spin.isRunning && !sky.opened.is && Math.abs(round.wheel.speed) < 5;
    walls.tick(now, since, { brings: isSlow && zoom.to >= OPEN ? (zoom.at > 6.3 ? [0, 1, -1] : [0]) : [], isOpen: zoom.at > OPEN + 0.01 });
  }

  #ground(now: number, since: number): void {
    const { play: { pointer, glass, landing }, round, side, spin, sky } = this.#parts;
    const { look, u } = round;
    const at = pointer && !this.#hand.isHeld && !this.#keying.isOn && look.z < 0.05 && !sky.isMeant ? round.under(pointer) : null;
    // On the way what was pointed at stays the one that is meant.
    if (look.z < 0.05 || u === 1) round.overLand = at?.what === "land" ? at.land : round.over === 1 ? round.overLand : -1;
    lightLanes(this.#parts, { pointer: this.#hand.isHeld || this.#keying.isOn ? null : pointer, held: this.#turning.held }, since);
    const rest = sky.rest;
    // While the covers still rise through the ground they lie on it. Then they stand behind its edge, as those of a moon do on a phone.
    const isFace = round.isFace && !sky.hasWallBehind;
    glass.comes = landing.part("ground");
    if (isFace) drawWorld(round, this.#night.tint, pointer);
    side?.picture.drawSpokes(rest.words);
    round.drawCovers(now, since, rest.covers);
    sky.drawBehind(now, since);
    landing.puts();
    if (!isFace) drawWorld(round, this.#night.tint, pointer);
    glass.layer("names");
    glass.comes = landing.part("word");
    round.drawNames(since, rest.words, this.#parts.spin.die);
    if (rest.die > 0.01) spin.draw(now, rest.die);
    glass.layer("ground");
  }

  /** Tells the page what is open, and whoever listens where they are. */
  #tells(): void {
    const { heard, side, round, approach: { zoom }, sky } = this.#parts;
    const said = this.#said;
    const { opened } = sky;
    // While a thumb still holds it, it hasn't gone anywhere.
    const now = opened.isIn ? MOON_LEVEL : zoom.level;
    if (side && !this.#isPinching && !this.#hand.isHeld && now !== said.level) heard.onLevel((said.level = now));
    if (this.#passes) return;
    // On the way nearer it is the word that opens, and none that passes the top before it.
    const word = round.words[zoom.to >= OPEN ? round.goal : round.wrap(Math.round(round.wheel.rest))]!;
    const open = opened.isIn ? opened.list.map((moon) => moon.word) : this.#isOpen ? [word] : [];
    const offer = open.length > 0 ? open : sky.words;
    if (keyOf(open) !== said.open) heard.onOpen(open);
    // The same words in another order are the same offer.
    const offered = keyOf(offer.toSorted((a, b) => a.at - b.at));
    if (offered !== said.offer) heard.onOffer(offer);
    [said.open, said.offer] = [keyOf(open), offered];
    const text = opened.isIn ? open.map((one) => one.text).join(", ") : this.#here(word);
    if (text !== said.text) heard.onTell((said.text = text));
  }
  /** Words go past an open one or its wall, and none of them is meant: until the die has brought one, and on a phone also while a thumb goes from one to the next. */
  get #passes(): boolean {
    const { side, round, approach: { zoom }, spin, sky } = this.#parts;
    if (zoom.to === WALL) return spin.isOnWay || round.guest !== null;
    return side !== null && zoom.to === OPEN && !sky.opened.isIn && this.#said.open !== "" && (this.#hand.isHeld || round.wheel.isRunning);
  }
  get #isOpen(): boolean {
    const { approach: { zoom }, spin } = this.#parts;
    return zoom.to === WALL || (zoom.to >= OPEN && !spin.isOnWay);
  }
  /** What is in the middle, for whoever listens. While the wheels turn that is still what was there before. */
  #here(word: Word): string {
    const { round, approach: { zoom }, spin } = this.#parts;
    if (spin.isOnWay) return this.#said.text;
    return zoom.level < 2 && zoom.at < WHEELS ? round.blocks[round.landAt[round.center]!]!.land.name : word.text;
  }
  /** Where a word stands now, by its middle, and how large it is: on its moon, or on the ground. */
  spotOf({ at }: Word): Point & { size: number } {
    const { sky, round } = this.#parts;
    const k = round.placeOf(at);
    const { x, y, size } = sky.spotOf(k) ?? round.wordSpot(k);
    return { x, y, size };
  }

  leave(): void {
    this.#eye.leave();
    this.#arrows?.leave();
    this.#keying.leave();
  }
}
