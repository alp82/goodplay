import type { Ball } from "../look.ts";
import { secretOf } from "../draw-lots.ts";
import { colorOf, WHITE } from "../draw-words.ts";
import { litBy } from "../lanes.ts";
import { LOOK } from "../groups.ts";
import { loopOf } from "../hall.ts";
import type { Side } from "../side.ts";
import type { Color } from "../paint/looks.ts";
import { clamp, mix, type Point, smooth } from "../play.ts";
import type { Spot } from "../places.ts";
import type { Under } from "../round.ts";
import type { Frame } from "./frame.ts";
import { type Balls, glide, keyOf, nthOf, on, type Place, polar, RIGHT, type Spoke, type Step, wordOf } from "./place.ts";
import { type Lies, Pressed } from "./pressed.ts";
import { plateOn, seamOn } from "../wall-seam.ts";
import type { Word } from "../words.ts";
import { type Written, write } from "./written.ts";

/** When each kind of thing goes on the way from the whole planet to the fan. Later all go together, because somebody only comes nearer. */
const GOES = { cover: [0, 0.94], name: [0.1, 0.96], word: [0.1, 0.96], area: [0, 0.9] } as const;
type Kind = keyof typeof GOES;
const LINE: Color = [0.85, 0.75, 1];
/** So many milliseconds a name takes from beside the thumb to where it belongs. */
const FLIES = 640;

/** The two steps between which one is, and how far: 0 is the one further out. */
interface Way {
  a: Step;
  b: Step | null;
  i: number;
  t: number;
  balls: Balls | null;
}
interface Cover {
  k: number;
  /** Undefined while it is on its way. */
  game: number | undefined;
  own: Place;
  seen: number;
  under: number;
}

/** Draws the planet of a phone between two of its steps. */
export class Picture {
  readonly #side: Side;
  readonly #frame: Frame;
  readonly pressed: Pressed;
  #way: Way;
  /** How much of the words is gone because the next ones are far away. */
  hush = 0;
  /** The name that somebody chose beside the thumb, on its way to where it belongs. */
  #flying: { g: number; from: Place; since: number } | null = null;
  /** By how much the wheel is turned so that what is meant goes straight to where it will be. */
  readonly #tilt = { of: -1, i: -1, last: 0, off: 0 };

  constructor(side: Side) {
    [this.#side, this.#frame] = [side, side.frame];
    this.pressed = new Pressed(this.#frame);
    this.#way = { a: side.whole, b: null, i: 0, t: 0, balls: null };
  }
  flies(g: number): void {
    this.#flying = { g, from: this.#side.marks.name(g), since: 0 };
  }

  /** Once in every picture, when everything has its place. */
  follows(since: number): void {
    const { count, steps, whole, fan, focus, look, marks } = this.#side;
    const i = Math.min(steps.length - 1, Math.floor(count));
    const t = count - i;
    const [a, b] = [steps[i]!, t > 0 ? steps[i + 1]! : null];
    [whole.isStill, fan.isAhead] = [count < 0.7, count < 1];
    whole.comes = count > 0 && count < 1 ? this.#frame.areaOf[focus.g]! : null;
    const { named } = this.#side;
    if (count < 0.02 || count > 0.98) whole.hub = count < 0.02 && named.seen > 0 ? named.land : focus.g;
    const now: Ball = { x: look.x, y: look.y, r: look.r, front: look.front };
    const balls = b && { a: a.ball(), b: b.ball(), now };
    this.#way = { a, b, i, t, balls };
    if (balls && b && (i === 1 || i === 2)) now.front += this.#tilted({ a, b, i, t, balls }, since);
    else this.#tilt.i = -1;
    if (this.#flying && (this.#flying.since += since) > FLIES) this.#flying = null;
    if (!marks.isOn) this.hush *= Math.exp(-since / 110);
    if (this.hush < 0.01 && !marks.isOn) this.hush = 0;
    this.pressed.clear();
  }
  /** As the wheel grows, a spoke would leave the window for a while. */
  #tilted({ a, b, i, t, balls }: { a: Step; b: Step; i: number; t: number; balls: Balls }, since: number): number {
    const tilt = this.#tilt;
    const { g, k } = this.#side.focus;
    const [from, to] = i === 1 ? [a.name(g), b.name(g)] : [a.word(k), b.word(k)];
    const [one, two] = [polar(balls.a, from), polar(balls.b, to)];
    const d = mix(balls.a.r + one.h, balls.b.r + two.h, t);
    // What lies behind the turning point comes as it comes.
    const isAhead = smooth(1.2, 0.95, Math.abs(one.a)) * smooth(1.2, 0.95, Math.abs(two.a));
    const want = isAhead * (Math.asin(clamp((mix(from.y, to.y, t) - this.#frame.mid) / d, -0.97, 0.97)) - mix(one.a, two.a, t));
    // Who turns to something else on the way sees no jump.
    const of = i === 1 ? -2 - g : k;
    tilt.off = i !== tilt.i ? 0 : of !== tilt.of ? tilt.last - want : tilt.off * Math.exp(-since / 90) * smooth(0, 0.05, t) * smooth(1, 0.95, t);
    [tilt.of, tilt.i, tilt.last] = [of, i, want + tilt.off];
    return tilt.last;
  }

  /** Where a thing is on its way. */
  #placeOf(kind: Kind, of: (step: Step) => Place, isStraight = false): Place {
    const { a, b, i, t, balls } = this.#way;
    if (!b || !balls) return of(a);
    const [from, to] = [of(a), of(b)];
    const [begins, ends] = GOES[kind];
    // A cover that leaves a blade becomes small first, so that all have room on their spokes.
    const sized = kind === "cover" && i === 1 && from.seen > 0 ? 1 - (1 - t) ** 2.2 : undefined;
    return glide(from, to, i > 0 ? t : smooth(begins, ends, t), { balls: isStraight ? null : balls, tilt: balls.now.front - this.#side.look.front, ...(sized === undefined ? {} : { sized }) });
  }
  #isIn(way: Way, what: "covers" | "words" | "names" | "spokes"): Set<number> {
    return new Set([...way.a[what](), ...(way.b?.[what]() ?? [])]);
  }
  /** Behind the names beside a thumb everything is dark. */
  #under(x: number): number {
    const { count, marks: { pop } } = this.#side;
    return pop === 0 ? 1 : 1 - pop * mix(0.86, 0.93, smooth(1, 2, count)) * smooth(0.34, 0.5, x / this.#frame.wide);
  }
  /** Under the page's head nothing is, once somebody is nearer. The wall has its own air. */
  #air(y: number, size: number): number {
    const { count } = this.#side;
    const { ceil } = this.#frame;
    const much = smooth(0.4, 0.9, count) * (1 - smooth(3.1, 3.6, count));
    return 1 - much * (1 - smooth(ceil - 14, ceil + 12, y - size * 0.37));
  }

  // --- The ground.
  wedges(): { area: number; turn: number }[] {
    const { a, b, t, balls } = this.#way;
    const { look, areas } = this.#side;
    const round = 2 * Math.PI;
    return areas.flatMap((_, area) => {
      const from = a.wedge(area);
      const to = b ? b.wedge(area) : from;
      const own = mix(from, to - Math.round((to - from) / round) * round, t) + (balls?.now.front ?? look.front);
      return [own - round, own].map((turn) => ({ area, turn }));
    });
  }
  /** The spokes go with their words: they lie folded in the blades of the fan, and spread out from there. */
  drawSpokes(alpha: number): void {
    const { a, b, i, t, balls } = this.#way;
    const ball = balls?.now ?? this.#side.look;
    // From the whole planet they grow with it.
    if (i === 0 && b) for (const id of b.spokes()) this.#drawSpoke(ball, b.spoke(id), { by: ball.r / b.ball().r, seen: alpha * smooth(0.55, 1, t) });
    if (i === 0) return;
    // Before the wall the wheel turns until its edge is below, and its spokes go.
    const next = i < 3 ? b : null;
    const seen = alpha * (b && !next ? 1 - smooth(0, 0.4, t) : 1);
    for (const id of this.#isIn({ ...this.#way, b: next }, "spokes")) {
      const from = a.spoke(id);
      const to = next?.spoke(id) ?? from;
      this.#drawSpoke(ball, { a: mix(from.a, to.a, t), from: mix(from.from, to.from, t), to: mix(from.to, to.to, t), seen: mix(from.seen, to.seen, t) }, { by: 1, seen });
    }
  }

  #drawSpoke(ball: Ball, { a, from, to, seen: own }: Spoke, { by, seen }: { by: number; seen: number }): void {
    if (own * seen < 0.01) return;
    const { x, y } = on(ball, a, ((from + to) / 2) * by - ball.r);
    this.#side.play.glass.shape(x, y, (to - from) * by, 1.3, { turn: a + ball.front - RIGHT, alpha: own * seen, color: LINE, foot: 1 });
  }

  // --- The covers.
  #gameOf(key: number): number | undefined {
    const [k, j] = [wordOf(key), nthOf(key)];
    const side = this.#side;
    if (side.count <= 2) return side.games(k)[j];
    const own = side.ranked(k)[j];
    if (side.count <= 3) return own;
    return side.rolled(k)?.games[j] ?? own;
  }
  drawCovers(alpha: number): void {
    if (alpha <= 0.01) return;
    const side = this.#side;
    const { play } = side;
    const all: Cover[] = [];
    // The spoke uses tower positions. The open word and the wall use ranks.
    const { a, b, i } = this.#way;
    const keys = i === 2 && b ? new Set([...a.covers().map(key => {
      const k = wordOf(key);
      const game = side.games(k)[nthOf(key)]!;
      return keyOf(k, side.ranked(k).indexOf(game));
    }), ...b.covers()]) : this.#isIn(this.#way, "covers");
    for (const key of keys) {
      const [k, j, game] = [wordOf(key), nthOf(key), this.#gameOf(key)];
      if (game === undefined && side.count <= 3) continue;
      const own = this.#coverOf(k, j);
      const { under = 0, size } = own;
      const seen = alpha * own.seen * this.#air(own.y, size) * this.#under(own.x) * (1 - this.hush) * (1 - smooth(0.86, 1, under));
      if (seen < 0.01 || own.x < -size || own.x > play.wide + size || own.y < -size || own.y > play.deep + size) continue;
      all.push({ k, game, own, seen, under });
    }
    // Those of the word that somebody goes to lie above the others, because they grow over them.
    const { k: front } = side.focus;
    const above = ({ k }: Cover) => (side.count > 2 && k === front ? 1 : 0);
    if (this.#way.b || side.count === 3) all.sort((one, other) => above(one) - above(other) || other.under - one.under);
    if (side.swap.t < 1) this.#drawOld(alpha);
    for (const cover of all) this.#drawCover(cover);
    if (side.count > 3) for (const k of side.wall.words()) this.#drawSeam(k, alpha * smooth(0.5, 1, side.tower.full));
  }
  #drawCover({ k, game, own, seen, under }: Cover): void {
    const side = this.#side;
    const { play } = side;
    if (game === undefined) return plateOn(play.glass, { ...own, w: own.size }, seen);
    const isNew = side.swap.t < 1 && side.swap.k === k && side.count > 3;
    play.put(game, own.x, own.y, own.size, { turn: own.turn, alpha: seen * (isNew ? side.swap.t : 1), ...litBy(side.lanes.of(side.landAt[k]!) * (1 - smooth(1.02, 1.3, side.count)), own.light ?? 1), shadow: smooth(18, 60, own.size) * (1 - under), secret: secretOf(side, k), blur: side.moved * smooth(3.85, 4, side.count), word: side.words[k]!.at });
    if (seen > 0.5 && under < 0.5) this.pressed.cover(k, own);
  }
  #drawSeam(k: number, alpha: number): void {
    const { wall, words } = this.#side;
    this.seam(wall.seam(loopOf(this.#side, k), this.#side.rolled(k)?.wheel.at ?? 0), colorOf(words[k]!.area), alpha, wall.aside(k));
  }
  /** Where a wall begins again, across all of its columns. */
  seam(at: Spot | null, color: Color, alpha: number, { x, y } = { x: 0, y: 0 }): void {
    const { wall, scale: s, play } = this.#side;
    if (at) seamOn(play.glass, { x: at.x + x, y: at.y + y, turn: at.turn }, { long: 3 * wall.tile, s, color, alpha: alpha * wall.air(at.y - wall.tile * 0.6) });
  }
  /** From an open word to its wall two games stay beside each other, and one that would have to go past others is somewhere else instead. */
  #coverOf(k: number, j: number): Place {
    const { i, t, a, b } = this.#way;
    const { one, wall } = this.#side;
    if (i === 2 && b) {
      const game = this.#side.ranked(k)[j]!;
      const slot = this.#side.games(k).indexOf(game);
      return this.#placeOf("cover", step => step.cover(k, step === a ? slot : j));
    }
    if (i < 3 || !b) return this.#placeOf("cover", (step) => step.cover(k, j));
    if (j < Math.min(one.rows, wall.rowsOf(k).kept) * 2) return this.#placeOf("cover", (step) => step.cover(k, j), true);
    const [from, to] = [a.cover(k, j), b.cover(k, j)];
    const wasSeen = from.seen > 0.01 && (from.under ?? 0) < 0.5;
    const near = this.#placeOf("cover", (step) => step.cover(k, 0), true);
    const by = { x: near.x - b.cover(k, 0).x, y: near.y - b.cover(k, 0).y, size: near.size / b.cover(k, 0).size };
    if (wasSeen && t < 0.4) return { ...from, y: from.y + near.y - a.cover(k, 0).y, seen: from.seen * smooth(0.36, 0.05, t) };
    return { ...to, x: to.x + by.x + (1 - t) * to.size * 0.5, y: to.y + by.y, size: to.size * by.size, seen: to.seen * smooth(0.3, 0.8, t) };
  }
  /** Games that were rolled far away, which the ones that come back take the place of. */
  #drawOld(alpha: number): void {
    const { swap, wall, play } = this.#side;
    const games = this.#side.rolled(swap.k)?.games ?? [];
    const [order, loop] = [wall.rowsOf(swap.k), loopOf(this.#side, swap.k)];
    for (const key of wall.covers()) {
      const [k, j] = [wordOf(key), nthOf(key)];
      if (k !== swap.k) continue;
      const { row, column } = order.placeOf(j);
      const game = games[order.gameAt(loop.near(row + swap.by), column)];
      const own = this.#coverOf(k, j);
      if (game !== undefined && own.seen > 0.01) play.put(game, own.x, own.y, own.size, { turn: own.turn, alpha: alpha * own.seen, light: 1, secret: secretOf(this.#side, k) });
    }
  }

  // --- The names.
  drawNames(alpha: number): void {
    if (alpha <= 0.01) return;
    const { marks, play: { glass } } = this.#side;
    marks.draw(glass, alpha);
    this.#drawBesideMarks(alpha);
    if (this.#side.count < 1) this.#drawAreas(alpha);
    this.#drawGroups(alpha);
    this.#drawWords(alpha);
    // Above everything else, because this is what somebody reads now.
    for (const { g, place } of marks.names()) if (g !== this.#flying?.g && place.seen > 0.01) this.#writes({ what: "group", id: g }, place, { alpha: place.seen, halo: 0.7 });
  }
  /** What the sign of a group has to know: the name that it stands beside, and every word. The fan has the names of many, and no sign. */
  #writes({ what, id }: Lies, place: Place, { alpha, halo = 0, color }: { alpha: number; halo?: number; color?: Color }): Written {
    const { text, area, at } = what === "word" ? this.#side.words[id]! : { text: this.#frame.land(id).name, area: this.#frame.land(id).area, at: undefined };
    const own = write(this.#frame, at === undefined ? { key: `n${text}` } : { key: `n${at}`, word: at }, text, place, { color: color ?? colorOf(area), alpha, halo });
    if (what === "word" || this.#side.count >= 1.5) this.#side.play.label({ what: what === "word" ? "word" : "group", text, area, x: own.x, y: own.y, half: own.half, size: place.size, high: own.high - 0.15 * place.size, turn: place.turn, seen: alpha });
    if (alpha > 0.4) this.pressed.name({ what, id }, own);
    return own;
  }
  /** The names of areas at their marks, and that of the one that is open at the top. */
  #drawBesideMarks(alpha: number): void {
    const { count, marks, fan, areas, whole, play } = this.#side;
    const { s, ceil } = this.#frame;
    const seen = alpha * (1 - smooth(2, 2.4, count));
    if (seen < 0.01) return;
    for (const [i, { what }] of areas.entries()) {
      const { name } = LOOK[what];
      const own = marks.area(i);
      // Further out its name stands at the planet, and comes from there.
      const there = count >= 1 ? seen : i === whole.comes ? 0 : Math.max(smooth(0.5, 1, count), marks.pop * (1 - smooth(0.4, 0.9, count)));
      if (own.seen * there > 0.01) {
        play.say({ key: `n${what} mark` }, name, own, { turn: own.turn, color: colorOf(what), alpha: own.seen * there * alpha, halo: 0.4 });
        // The signs that come out of names belong to those at the planet.
        if (count >= 1) play.label({ what: "area", text: name, area: what, x: own.x, y: own.y, half: this.#frame.measure(name, own.size) / 2, size: own.size, turn: own.turn, seen: own.seen * there });
      }
      // It comes from above, and goes there again when the name of a group takes its place.
      const title = fan.title(i);
      title.y -= 74 * s * (smooth(1, 1.75, count) + smooth(1, 0.55, count));
      const shown = alpha * title.seen * smooth(ceil - 16, ceil + 8, title.y);
      if (shown > 0.01) write(this.#frame, { key: `n${what} open` }, name, title, { color: colorOf(what), alpha: shown, halo: 0.5 });
    }
  }
  /** Around the whole planet. The name of the one that opens goes to its marks, and the others leave with the planet. */
  #drawAreas(alpha: number): void {
    const { areas, whole, fan, marks, play } = this.#side;
    const { t } = this.#way;
    for (const [i, { what }] of areas.entries()) {
      const isComing = i === whole.comes;
      const own = this.#placeOf("area", (step) => (step === whole ? whole.area(i) : isComing ? marks.area(i) : fan.ringed(i)));
      const { bend } = whole.area(i);
      const seen = alpha * own.seen * (1 - whole.asides * (1 - t));
      if (seen < 0.01) continue;
      const { name } = LOOK[what];
      const half = this.#frame.measure(name, own.size) / 2;
      play.say({ key: `n${what} around` }, name, own, { turn: own.turn, bend: bend * (1 - smooth(0, 0.9, t)), color: colorOf(what), alpha: seen, halo: t > 0.02 ? 0.5 : 0 });
      play.label({ what: "area", text: name, area: what, x: own.x, y: own.y, half, size: own.size, turn: own.turn, seen });
      if (seen > 0.5) this.pressed.name({ what: "area", id: i }, { x: own.x, y: own.y, half: half + 4, high: Math.max(own.size * 0.6, 14), turn: own.turn });
    }
  }
  /** Things leave the window without fading, and nobody has to hear of them there. */
  #isOutside({ x, y, size }: Place): boolean {
    const { play } = this.#side;
    return y < -3 * size || y > play.deep + 3 * size || x < -400 * this.#frame.s || x > play.wide;
  }
  #drawGroups(alpha: number): void {
    const { count, whole, marks, litLand, named } = this.#side;
    const { i, t } = this.#way;
    const { floor, s } = this.#frame;
    for (const g of this.#isIn(this.#way, "names")) {
      // To the wall it goes straight up, before anything grows under it.
      let own = this.#placeOf("name", (step) => step.name(g), i === 3);
      let seen = alpha * own.seen * (i === 3 ? smooth(0.3, 0.04, t) : 1);
      // Below the line there is more to read.
      seen *= 1 - smooth(0.9, 1, count) * smooth(floor + 2 * s, floor + 26 * s, own.y);
      // What the planet said in its middle was about the planet.
      if (i === 0 && g === whole.hub) seen *= (1 - smooth(0.04, 0.4, t) * smooth(1, 0.6, t)) * named.on(smooth(0.6, 0.7, t));
      // While the words of a group are still close together its name makes room for the first of them.
      if (i === 1) own.y -= 120 * s * t * (1 - t);
      if (this.#flying?.g === g) {
        const e = smooth(0, FLIES, this.#flying.since);
        [own, seen] = [{ ...glide(this.#flying.from, { ...own, seen: 1 }, e, { balls: null }), stack: 0 }, alpha];
      } else {
        const others = g === marks.chosen || Math.round(count) !== 1 ? 1 : 1 - 0.55 * marks.pop;
        seen *= this.#under(own.x + 60 * s) * others * (count < 1 ? 1 - whole.asides * (1 - smooth(0.3, 0.9, count)) : 1 - this.hush);
      }
      if (seen < 0.01 || this.#isOutside(own)) continue;
      this.#writes({ what: "group", id: g }, own, { alpha: seen, halo: 0.55, ...(g === litLand && count > 0.5 ? { color: WHITE } : {}) });
    }
  }
  #wordPlace(k: number): Place {
    // Before the wall the wheel turns, and only the open word goes straight to its place on the ground.
    return this.#placeOf("word", (step) => step.word(k), this.#way.i === 3 && this.#side.wall.isHere(k));
  }
  #drawWords(alpha: number): void {
    const side = this.#side;
    const { guest, marks, litWord } = side;
    for (const k of this.#isIn(this.#way, "words")) {
      const own = this.#wordPlace(k);
      const word = side.words[k]!;
      let seen = alpha * own.seen * (1 - this.hush);
      // The open one needs the room of those beside it.
      if (this.#way.i === 3 && !side.wall.isHere(k)) seen *= smooth(0.5, 0.12, this.#way.t);
      if (marks.pop > 0) seen *= this.#under(own.x + this.#frame.measure(word.text, own.size)) * (1 - 0.45 * marks.pop);
      if (seen < 0.01 || this.#isOutside(own)) continue;
      if (guest?.k === k) this.foot(guest.words, seen, side.wall.aside(k));
      else this.#writes({ what: "word", id: k }, own, { alpha: seen, color: side.isLit(k) || k === litWord ? colorOf(word.area) : WHITE });
    }
  }
  /** The words of a moon, on the ground before its wall. */
  foot(words: readonly Word[], alpha: number, { x, y } = { x: 0, y: 0 }): void {
    const { play, wall } = this.#side;
    const { s } = this.#frame;
    const isSecret = play.secrets.of(words) !== 0;
    const places = words.map(({ text }) => wall.foot(text, isSecret));
    const size = Math.min(...places.map((one) => one.size), words.length > 1 ? (words.length > 2 ? 21 : 26) * s : Infinity);
    for (const [n, { text, area }] of words.entries()) {
      const own = places[n]!;
      const up = words.length > 1 ? (words.length - 1 - n) * size * 1.16 - 12 * s : 0;
      write(this.#frame, { key: `n${text} together` }, text, { x: own.x + x, y: own.y + y - up, size, stack: words.length > 1 ? 0 : own.stack, turn: 0, seen: 1 }, { color: colorOf(area), alpha });
    }
  }

  // --- What lies under a finger.
  under(at: Point): Under {
    return this.pressed.under(at, this.#side);
  }
  wordNear(at: Point, within: number): number | null {
    return this.pressed.nearest(at, "word", within);
  }
  /** Where a word stands, by its middle. */
  spotOf(k: number): Spot & { size: number } {
    const side = this.#side;
    const own = this.#wordPlace(side.wrap(k));
    const half = this.#frame.width(this.#frame.text(side.wrap(k)), own.size, own.stack) / 2;
    return { x: own.x + Math.cos(own.turn) * half, y: own.y + Math.sin(own.turn) * half, turn: own.turn, size: Math.max(8, own.size) };
  }
}
