import { WHEELS } from "../groups.ts";
import type { Parts } from "../parts.ts";
import { clamp, type Point, smooth } from "../play.ts";
import type { Side } from "../side.ts";
import { nearest } from "./place.ts";

/** So many milliseconds a thumb has to stay on the marks to take hold of them, and so far it has to go. */
const [STAYS, MOVES] = [190, 7];
/** Whoever has hold of them already may go a little further across. */
const FIRM = 22;
/** What a thumb asked for by going across the marks: nothing yet, or a movement that has nothing to do with them. */
type Meant = "marks" | "across";

/** A thumb on the marks at the edge. What is behind the names follows it, and where it leaves them somebody goes in. */
export class Thumb {
  readonly #parts: Parts;
  readonly #side: Side;
  #held: { from: Point; at: Point; since: number; hasMoved: boolean } | null = null;
  /** The planet goes aside for the names with a spring that has no bounce. */
  #speed = 0;
  constructor(parts: Parts, side: Side) {
    [this.#parts, this.#side] = [parts, side];
  }
  /** False when there is nothing of it there. */
  down(at: Point, now: number): boolean {
    const { marks, count } = this.#side;
    if (!marks.holds(at, count > 2.5)) return false;
    this.#held = { from: at, at, since: now, hasMoved: false };
    return true;
  }
  /** Whoever goes across the marks swipes, as everywhere. */
  move(at: Point, now: number): Meant {
    const held = this.#held;
    if (!held) return "across";
    const { marks } = this.#side;
    const [dx, dy] = [Math.abs(at.x - held.from.x), Math.abs(at.y - held.from.y)];
    held.at = at;
    if (!held.hasMoved && Math.hypot(dx, dy) > (marks.isOn ? FIRM : MOVES)) {
      held.hasMoved = true;
      if (dx > dy * 1.25) {
        marks.drop();
        this.#held = null;
        return "across";
      }
      if (!marks.isOn) marks.take(held.from.y, now);
    }
    if (marks.isOn) marks.move(at.y, now);
    return "marks";
  }
  up(now: number, { isLost, wasTap }: { isLost: boolean; wasTap: boolean }): void {
    const held = this.#held;
    const { marks } = this.#side;
    this.#held = null;
    if (!held) return;
    // A short press means an area, because a mark alone is too thin for a finger.
    if (!marks.isOn) return void (wasTap && !isLost && this.#parts.approach.toArea(this.#side, marks.areaAt(held.at.y), now));
    if (isLost) return marks.drop();
    this.#parts.play.hints.did("marks");
    this.#toGroup(marks.leave(now), now);
  }
  /** From the whole planet it leads through the fan, so that somebody sees where the group belongs. */
  #toGroup(g: number, now: number): void {
    const { approach } = this.#parts;
    const { group, picture, count, wheel, frame } = this.#side;
    picture.flies(g);
    approach.turned();
    const at = group.startOf(g);
    if (count > 1.02 && Math.abs(group.away(g)) > frame.high) this.#hurries(g);
    if (Math.abs(count - 2) < 0.02 && approach.zoom.to === WHEELS) return wheel.fly(this.#side.short(at), now);
    approach.leads(at, WHEELS, count < 0.5 ? 0.72 : 0.86);
  }
  /** Whoever goes far has nothing rushing past: what was there is gone, and the new comes from nearby. */
  #hurries(g: number): void {
    const { group, frame, wheel, picture } = this.#side;
    const away = group.away(g);
    wheel.put(group.placeFrom(away - Math.sign(away) * frame.high * 0.3));
    picture.hush = 1;
  }

  /** Once in every picture, before everything gets its place. */
  tick(now: number, since: number): void {
    const { marks, count, frame, focus, whole } = this.#side;
    const { zoom } = this.#parts.approach;
    if (this.#held && !marks.isOn && !this.#held.hasMoved && now - this.#held.since > STAYS) marks.take(this.#held.at.y, now);
    if (marks.isOn) this.#follows(marks.chosen, since);
    const isAside = marks.isOn || (whole.asides > 0.5 && zoom.to > 0 && count < 1);
    const [to, tight] = [isAside ? 1 : 0, 0.019];
    const [off, fades] = [whole.asides - to, Math.exp(-tight * since)];
    const by = (this.#speed + tight * off) * since;
    [whole.asides, this.#speed] = [to + (off + by) * fades, (this.#speed - tight * by) * fades];
    if (!isAside && whole.asides < 0.002) [whole.asides, this.#speed] = [0, 0];
    whole.leans = whole.asides * (1 - smooth(0, 0.6, count));
    marks.tick(now, since, { lit: Math.round(count) === 1 ? null : focus.g, area: frame.areaOf[focus.g]! });
  }
  /** What is behind the names goes to the group that is chosen now. */
  #follows(g: number, since: number): void {
    const side = this.#side;
    const { count, whole, group, slide, picture, frame, wheel } = side;
    const part = 1 - Math.exp(-since / 95);
    let isFar = false;
    if (count < 0.5) {
      const away = nearest(whole.middleOf(g) - side.along(wheel.at), side.span);
      const most = (since * 0.0022 * side.span) / Math.PI / 2;
      wheel.put(side.atAlong(side.along(wheel.at) + clamp(away * part, -most, most)));
    } else if (count < 1.5) {
      const { from, to } = frame.land(g);
      slide.leans(Math.floor((from + to - 1) / 2), part, since * 0.0075);
    } else if (count < 2.5) {
      const away = group.away(g);
      isFar = Math.abs(away) > frame.high;
      if (!isFar) wheel.put(group.placeFrom(away * part));
      else if (picture.hush > 0.93) this.#hurries(g);
    }
    picture.hush += ((isFar ? 1 : 0) - picture.hush) * (1 - Math.exp(-since / (isFar ? 40 : 110)));
  }
}
