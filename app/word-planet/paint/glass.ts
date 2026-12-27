import { failed } from "../../planet/lost.ts";
import { Covers, type Games } from "./covers.ts";
import { type Batch, Drawing } from "./drawing.ts";
import type { Ink, Letters, SetText } from "./letters.ts";
import type { Ball, Color, CoverLook, Moon, ShapeLook, WordLook, World } from "./looks.ts";
import type { Hiding, Seen } from "./veil/painter.ts";

const WHITE: Color = [1, 1, 1];
type Kind = "covers" | "words" | "shapes" | "tiles" | "veils";

/** Where something can lie that is put only once all else is there: behind the names, or on the ground behind the moons. */
export type Layer = "names" | "ground";

/** Something with a program of its own, drawn where it was put. */
export interface Pass {
  draw(gl: WebGL2RenderingContext, view: { wide: number; tall: number; ratio: number; now: number }): void;
}

/** How much of something is there that comes or goes, and how far below its place it is, in pixels. */
export interface Comes {
  down: number;
  seen: number;
}
export const THERE: Comes = { down: 0, seen: 1 };

/** The graphics side of a canvas. */
export function graphicsOf(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw failed(gl);
  return gl;
}

/**
 * The painter: the night, worlds with their wheels, covers, words and soft shapes, all by the graphics side, in the order in which they are put.
 *
 *   glass.begin(now)                                  once in every picture
 *   glass.world({ … })                                a disc with up to four turning bands
 *   glass.put(game, x, y, w, { turn, blur, … })       a cover. Before its picture is here it is a tile in its own color, and the picture fades in on it
 *   glass.say(text, x, y, size, { bend, blur, … })    a word. `bend` is 1 / radius of the arc on which its letters stand, 0 for a straight line
 *   glass.shape(x, y, w, h, { … })                    a soft or sharp plate, a line, a light
 *   glass.end()
 *
 * `blur` is by how many pixels a thing moved along its own line in this picture. At rest it is 0.
 * Later ones lie on earlier ones. Covers one after the other and words one after the other are one order to the graphics side, so every change between them costs one more.
 */
export class Glass {
  readonly letters: Letters;
  readonly covers: Covers;
  readonly canvas: HTMLCanvasElement;
  readonly #drawing: Drawing;
  readonly #games: Games;
  #batches: Batch[] = [];
  #ball: Ball | null = null;
  /** The covers of a round world that hide something wait until all others are put, because what is on them flies over those. */
  #later: { from: number; ball: Ball } | null = null;
  #since = 16;
  #isLate = false;
  frame = 0;
  now = 0;
  wide = 0;
  tall = 0;
  ratio = 1;
  /** Up to three lights in the night, with how far each reaches and its color. */
  lights: [x: number, y: number, w: number, h: number, r: number, g: number, b: number][] = [];
  /** The air above a world, and how strong it is. */
  ground: [x: number, y: number, r: number, much: number] = [0, 0, 1, 0];
  stars = 0;
  turn = 0;
  tint: Color = [0.33, 0.23, 0.5];
  /** How bright the line on the planet's edge is. */
  rim = 1;
  /** What is put from now on that isn't a cover comes or goes so. */
  comes: Comes = THERE;
  /** Nobody sees this picture, so nothing is painted. */
  isUnseen = false;
  /** To ask for a size takes long while another page sleeps, comes or goes. Then it stays what it was, or what somebody says. */
  keepsSize = false;
  /** The letters as distances (`letters.ts`), for whoever draws around them. */
  readonly ink: Uint8Array;
  readonly #layers: Record<Layer, Pass[]> = { names: [], ground: [] };

  constructor(gl: WebGL2RenderingContext, { map, games, letters, ink, workers }: { map: string; games: Games; letters: Letters; ink: Ink; workers: Worker[] }) {
    [this.canvas, this.#games, this.letters, this.ink] = [gl.canvas as HTMLCanvasElement, games, letters, ink.points];
    this.covers = new Covers(gl, { map, games, workers });
    this.#drawing = new Drawing(gl, letters, ink, this.covers);
  }

  /** Whether the browser has taken the graphics card away. Then nothing can be drawn, and no program made. */
  get isLost(): boolean {
    return this.#drawing.isLost;
  }

  /** Who says what the covers of a word that gives something away hide. */
  set hiding(hiding: Hiding) {
    this.#drawing.hiding = hiding;
  }

  begin(now: number): void {
    const canvas = this.canvas;
    this.ratio = Math.min(devicePixelRatio, 2);
    if (!this.keepsSize) [this.wide, this.tall] = [canvas.clientWidth, canvas.clientHeight];
    const [width, height] = [Math.round(this.wide * this.ratio), Math.round(this.tall * this.ratio)];
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    this.#drawing.begin();
    this.#batches = [];
    this.#layers.names.length = this.#layers.ground.length = 0;
    this.frame += 1;
    this.#since = now - this.now;
    this.#isLate = this.#since > 19;
    this.now = now;
    this.covers.begin(now);
    // Everything is used once before it is needed, because the first use is slow.
    if (this.frame >= 3) return;
    this.shape(-99, -99, 2, 2);
    this.ball({ x: -99, y: -99, r: 20, ground: 1 });
    this.moon({ x: -99, y: -99, r: 20, tint: WHITE, alpha: 1, front: true });
  }

  /** A cover's own color, from 0 to 1. */
  color(game: number): Color {
    const { colors } = this.#games;
    return [colors[game * 3]! / 255, colors[game * 3 + 1]! / 255, colors[game * 3 + 2]! / 255];
  }

  /** What `tile` puts from now on lies on this world. */
  ball(ball: Ball): void {
    this.#flush();
    this.#ball = ball;
    const many = this.#drawing.many.tiles;
    this.#batches.push({ kind: "tiles", from: many.count, to: many.count, ball });
    if (!ball.ground || many.count >= many.most) return;
    many.data.fill(0, many.count * many.each, (many.count + 1) * many.each);
    many.data.set([0, 0, ball.r * 2.3, 0, ball.ground, 1], many.count * many.each);
    many.data.set([0.075, 0.055, 0.1], many.count * many.each + 16);
    this.#put("tiles");
  }

  moon(moon: Moon): void {
    this.#flush();
    if (moon.alpha > 0.004 && moon.r > 1) this.#batches.push({ kind: "moon", moon });
  }

  world(world: World): void {
    this.#flush();
    const { down, seen } = this.comes;
    if (world.alpha * seen > 0.004 && world.r > 1) this.#batches.push({ kind: "world", world: { ...world, y: world.y + down, alpha: world.alpha * seen } });
  }

  add(pass: Pass): void {
    this.#flush();
    this.#batches.push({ kind: "pass", pass });
  }

  /** Here lies what `under` puts there until the end of this picture. */
  layer(name: Layer): void {
    this.add({ draw: (gl, view) => { for (const pass of this.#layers[name]) pass.draw(gl, view); } });
  }
  under(name: Layer, pass: Pass): void {
    this.#layers[name].push(pass);
  }

  /** The next free place for one of its kind, or null when all are taken. */
  #room(kind: Kind) {
    const many = this.#drawing.many[kind];
    if (many.count >= many.most) return null;
    if (this.#later && kind === "veils") return many;
    if (kind !== "tiles") this.#flush();
    if (this.#batches.at(-1)?.kind !== kind) this.#batches.push({ kind, from: many.count, to: many.count, ball: kind === "tiles" ? this.#ball : null });
    return many;
  }
  #put(kind: Kind): void {
    const many = this.#drawing.many[kind];
    many.count += 1;
    if (this.#later && kind === "veils") return;
    const last = this.#batches.at(-1)!;
    if ("to" in last) last.to = many.count;
  }

  #flush(): void {
    const later = this.#later;
    this.#later = null;
    if (!later) return;
    const { count } = this.#drawing.many.veils;
    this.#drawing.sort(later.from, count);
    this.#batches.push({ kind: "veils", from: later.from, to: count, ball: later.ball });
  }

  shape(x: number, y: number, w: number, h: number, { turn = 0, alpha: full = 1, color = WHITE, round = 0, soft = 0, foot = 1 }: ShapeLook = {}): void {
    const { down, seen } = this.comes;
    const alpha = full * seen;
    if (alpha < 0.004) return;
    const many = this.#room("shapes");
    if (!many) return;
    const [d, o] = [many.data, many.count * many.each];
    d[o] = x; d[o + 1] = y + down; d[o + 2] = w; d[o + 3] = h; d[o + 4] = turn; d[o + 5] = Math.min(round, w / 2, h / 2); d[o + 6] = soft; d[o + 7] = alpha;
    d[o + 8] = color[0]; d[o + 9] = color[1]; d[o + 10] = color[2]; d[o + 11] = foot;
    this.#put("shapes");
  }

  measure(text: string, size: number, loud?: number): number {
    return this.letters.measure(text, size, loud);
  }

  /** `x` and `y` are the middle of its small letters, and `turn` the turn of the line there. */
  say(text: string, x: number, y: number, size: number, look: WordLook = {}): void {
    const { align = "center", blur = 0, loud = this.letters.loudness(size) } = look;
    const alpha = (look.alpha ?? 1) * this.comes.seen;
    if (alpha < 0.01 || size < 2.5) return;
    const own = this.letters.set(text);
    const room = this.letters.room(size);
    const wide = (own.wide[1] + (own.wide[0] - own.wide[1]) * loud + (own.many - 1) * room) * size;
    const reach = wide + size + blur;
    if (x < -reach || y < -reach || x > this.wide + reach || y > this.tall + reach) return;
    this.#write(own, { x, y: y + this.comes.down, size, room, loud, start: align === "center" ? -wide / 2 : align === "left" ? 0 : -wide }, { ...look, alpha });
  }
  /** Letter after letter, from `start` along its line. */
  #write({ glyphs, before, quiet, loud: strong }: SetText, { x, y, size, room, loud, start }: { x: number; y: number; size: number; room: number; loud: number; start: number }, { turn = 0, alpha = 1, color = WHITE, bend = 0, blur = 0, halo = 0, hollow = 0 }: WordLook): void {
    const many = this.#room("words");
    if (!many) return;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const d = many.data;
    const [margin, seen] = [size * 1.5 + blur, Math.min(1, alpha)];
    for (let k = 0; k < glyphs.length && many.count < many.most; k += 1) {
      const along = start + (quiet[k]! + (strong[k]! - quiet[k]!) * loud + before[k]! * room) * size;
      const angle = along * bend;
      // Every letter stands on the arc itself, and is turned as the arc is there.
      const [dx, dy] = bend === 0 ? [along, 0] : [Math.sin(angle) / bend, (1 - Math.cos(angle)) / bend];
      const [px, py] = [x + dx * c - dy * s, y + dx * s + dy * c];
      if (px < -margin || py < -margin || px > this.wide + margin || py > this.tall + margin) continue;
      const o = many.count * many.each;
      d[o] = px; d[o + 1] = py; d[o + 2] = turn + angle; d[o + 3] = size;
      d[o + 4] = glyphs[k]!; d[o + 5] = loud; d[o + 6] = seen; d[o + 7] = blur;
      d[o + 8] = color[0]; d[o + 9] = color[1]; d[o + 10] = color[2]; d[o + 11] = halo; d[o + 12] = hollow;
      this.#put("words");
    }
  }

  /** Asks for the picture of a cover that will be seen soon at that width. */
  soon(game: number, w: number): void {
    this.covers.want(game, w * this.ratio * 0.5);
  }

  put(game: number, x: number, y: number, w: number, look: CoverLook = {}): void {
    const reach = w * 0.95 + (look.blur ?? 0) / 2;
    if (x < -reach || y < -reach || x > this.wide + reach || y > this.tall + reach) return;
    this.#cover("covers", game, { x, y, w }, { look, seen: { x, y, w } });
  }

  /** A cover on the world that was begun last. `u` and `v` are how far it lies from its middle, along its ground. Gives where it is seen. */
  tile(game: number, u: number, v: number, w: number, look: CoverLook = {}): { x: number; y: number; w: number } | null {
    if (!this.#ball) return null;
    const { x, y, r } = this.#ball;
    const far = Math.hypot(u, v) / r;
    if (far > 1.56 + w / r) return null;
    const by = far < 0.0001 ? 1 : Math.sin(Math.min(far, 1.5708)) / far;
    const seen = { x: x + u * by, y: y + v * by, w: w * by };
    if (seen.x < -w || seen.y < -w || seen.x > this.wide + w || seen.y > this.tall + w) return null;
    this.#cover("tiles", game, { x: u, y: v, w }, { look, seen });
    return seen;
  }

  #cover(on: "covers" | "tiles", game: number, { x, y, w }: Seen, { look, seen }: { look: CoverLook; seen: Seen }): void {
    const { turn = 0, alpha = 1, light = 1, glow = 0, shadow = 1, air = 0, blur = 0, secret = 0 } = look;
    if (alpha < 0.004 || w < 1) return;
    const hiding = this.#hides(secret, game, seen);
    if (hiding && on === "tiles" && this.#ball) this.#later ??= { from: this.#drawing.many.veils.count, ball: this.#ball };
    const kind = hiding ? "veils" : on;
    const many = this.#room(kind);
    if (!many) return;
    const [d, o, sees] = [many.data, many.count * many.each, w * this.ratio];
    d[o] = x; d[o + 1] = y; d[o + 2] = w; d[o + 3] = turn;
    d[o + 4] = alpha; d[o + 5] = light; d[o + 6] = glow; d[o + 7] = shadow;
    // Nobody sees more of what flies by.
    if (alpha > 0.3 && blur < w * 0.5) this.covers.want(game, sees);
    this.covers.describe(game, sees, air, d, o + 8);
    d[o + 20] = blur / w;
    hiding?.write(d, o + 21, secret, game);
    this.#put(kind);
  }

  /** What hides that cover. One that is all open is a cover like any other. */
  #hides(secret: number, game: number, seen: Seen): Hiding | null {
    const { hiding } = this.#drawing;
    return secret !== 0 && hiding !== null && hiding.openness(secret, game, seen) < 1 ? hiding : null;
  }

  end(): void {
    this.#flush();
    this.covers.end(this.#isLate);
    if (!this.isUnseen) this.#drawing.draw(this, this.#since, this.#batches);
  }

  leave(): void {
    this.covers.leave();
    this.#drawing.leave();
  }
}
