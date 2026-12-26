import { BALL_F, BALL_V, COVER_F, COVER_V } from "./cover-shaders.ts";
import type { Covers } from "./covers.ts";
import type { Pass } from "./glass.ts";
import { type Inks, inksOf } from "./ink.ts";
import type { Ink, Letters } from "./letters.ts";
import type { Ball, Color, Moon, World } from "./looks.ts";
import { makeProgram, Many, meshOf, plateOf, type Program } from "./programs.ts";
import { AIR, FLAT, MOON_F, MOON_V, SHAPE_F, SHAPE_V, WORD_F, WORD_V, WORLD } from "./shaders.ts";
import { type Hiding, VeilPainter } from "./veil/painter.ts";

type Kind = "covers" | "words" | "shapes" | "tiles";
type Counted = Kind | "veils";
/** One order to the graphics side. */
export type Batch = { kind: Counted; from: number; to: number; ball: Ball | null } | { kind: "world"; world: World } | { kind: "moon"; moon: Moon } | { kind: "pass"; pass: Pass };

/** What of a picture is not one of its things. */
export interface View {
  wide: number;
  tall: number;
  ratio: number;
  now: number;
  tint: Color;
  lights: readonly (readonly [x: number, y: number, w: number, h: number, r: number, g: number, b: number])[];
  ground: readonly [x: number, y: number, r: number, much: number];
  stars: number;
  turn: number;
}

/** The programs of the graphics side, and the orders that they get. */
export class Drawing {
  readonly many: Record<Counted, Many>;
  /** Says what is hidden, as soon as somebody has something to hide. */
  hiding: Hiding | null = null;
  #veils: VeilPainter | null = null;
  readonly #gl: WebGL2RenderingContext;
  readonly #letters: Letters;
  readonly #covers: Covers;
  readonly #inks: Inks;
  readonly #programs: Record<Kind | "moon" | "air" | "world", Program>;
  readonly #plain: WebGLVertexArrayObject;

  constructor(gl: WebGL2RenderingContext, letters: Letters, ink: Ink, covers: Covers) {
    [this.#gl, this.#letters, this.#covers] = [gl, letters, covers];
    this.#programs = {
      covers: makeProgram(gl, COVER_V, COVER_F), tiles: makeProgram(gl, BALL_V, BALL_F), words: makeProgram(gl, WORD_V, WORD_F), shapes: makeProgram(gl, SHAPE_V, SHAPE_F),
      moon: makeProgram(gl, MOON_V, MOON_F), air: makeProgram(gl, FLAT, AIR), world: makeProgram(gl, FLAT, WORLD),
    };
    this.#plain = gl.createVertexArray();
    gl.bindVertexArray(this.#plain);
    const plate = plateOf(gl);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const bent = meshOf(gl);
    this.many = {
      covers: new Many(gl, plate, [4, 4, 4, 4, 4, 1], 6000), words: new Many(gl, plate, [4, 4, 4, 1], 16000), shapes: new Many(gl, plate, [4, 4, 4], 1500),
      tiles: new Many(gl, bent, [4, 4, 4, 4, 4, 1], 1500), veils: new Many(gl, bent, [4, 4, 4, 4, 4, 1, 4], 1500),
    };
    this.#inks = inksOf(gl, letters, ink);
  }

  begin(): void {
    for (const many of Object.values(this.many)) many.count = 0;
  }

  /** Of the covers that hide something, in the order in which they are drawn. */
  sort(from: number, to: number): void {
    this.#veils?.sort(from, to);
  }

  draw(view: View, since: number, batches: Batch[]): void {
    const gl = this.#gl;
    if (this.hiding && this.many.veils.count > 0) (this.#veils ??= new VeilPainter(gl, this.many.veils, this.#covers)).begin(view.now, since, this.hiding);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.disable(gl.BLEND);
    this.#air(view);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const many of Object.values(this.many)) many.bring();
    for (const batch of batches) {
      if (batch.kind === "world") this.#world(view, batch.world);
      else if (batch.kind === "moon") this.#moon(view, batch.moon);
      else if (batch.kind === "pass") batch.pass.draw(gl, view);
      else if (batch.to <= batch.from) continue;
      else if (batch.kind !== "veils") this.#some(view, { ...batch, kind: batch.kind });
      else if (this.hiding) this.#veils?.draw(view, batch, this.hiding, clipsOf(batch.ball));
    }
    gl.bindVertexArray(null);
  }

  /** Begins with a program that draws over all of the picture or over a part of it that it finds itself. */
  #use(name: "moon" | "air" | "world" | Kind, { wide, tall, ratio }: View): Program["at"] {
    const gl = this.#gl;
    const { own, at } = this.#programs[name];
    gl.useProgram(own);
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    return at;
  }

  #air(view: View): void {
    const gl = this.#gl;
    gl.bindVertexArray(this.#plain);
    const at = this.#use("air", view);
    const [lights, tints] = [new Float32Array(12).fill(1), new Float32Array(9)];
    for (const [k, [x, y, w, h, r, g, b]] of view.lights.slice(0, 3).entries()) {
      lights.set([x, y, w, h], k * 4);
      tints.set([r, g, b], k * 3);
    }
    gl.uniform4fv(at("lights"), lights);
    gl.uniform3fv(at("tints"), tints);
    gl.uniform4f(at("ground"), ...view.ground);
    gl.uniform3f(at("tint"), ...view.tint);
    gl.uniform1f(at("stars"), view.stars);
    gl.uniform1f(at("turn"), view.turn);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  #moon(view: View, { x, y, r, tint, alpha, front, hover = 0 }: Moon): void {
    const gl = this.#gl;
    gl.bindVertexArray(this.#plain);
    const at = this.#use("moon", view);
    gl.uniform4f(at("moon"), x, y, r, alpha);
    gl.uniform3f(at("tint"), ...tint);
    gl.uniform2f(at("how"), front === "line" ? 2 : front ? 1 : 0, hover);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  #some(view: View, { kind, from, to, ball }: { kind: Kind; from: number; to: number; ball: Ball | null }): void {
    const gl = this.#gl;
    const at = this.#use(kind, view);
    this.many[kind].ready(from);
    if (kind === "covers" || kind === "tiles") {
      gl.uniform3f(at("tint"), ...view.tint);
      if (ball) this.#ball(at, ball);
      const { small, middle, sharp, large } = this.#covers;
      this.#textures(gl.TEXTURE_2D_ARRAY, at, { small: small.texture, middle: middle.texture, sharp: sharp.texture, large: large.texture });
    } else if (kind === "words") this.#halos(at, from, to);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.many[kind].corners, to - from);
  }

  #textures(target: number, at: Program["at"], textures: Record<string, WebGLTexture>): void {
    const gl = this.#gl;
    for (const [k, [name, texture]] of Object.entries(textures).entries()) {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(target, texture);
      gl.uniform1i(at(name), k);
    }
  }

  /** Where a round world is, and the circles inside and outside of which it is seen. */
  #ball(at: Program["at"], ball: Ball): void {
    const gl = this.#gl;
    gl.uniform3f(at("ball"), ball.x, ball.y, ball.r);
    gl.uniform1f(at("round"), ball.round ?? 1);
    gl.uniform4fv(at("clips"), clipsOf(ball));
  }

  /** All dark lights behind letters come first, so that none lies on a letter beside it. */
  #halos(at: Program["at"], from: number, to: number): void {
    const gl = this.#gl;
    const { wide, tall, em, pad, up, down } = this.#letters.file;
    const [letters, sums, table] = this.#inks;
    this.#textures(gl.TEXTURE_2D, at, { letters, sums, table });
    gl.uniform2f(at("sheet"), wide, tall);
    gl.uniform4f(at("em"), em, pad, up, down);
    const { data, each } = this.many.words;
    let hasHalo = false;
    for (let k = from; k < to && !hasHalo; k += 1) hasHalo = data[k * each + 11]! > 0;
    gl.uniform1f(at("halo"), 1);
    if (hasHalo) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    gl.uniform1f(at("halo"), 0);
  }

  #world(view: View, { x, y, r, tint, alpha, edge = 1, reach = 1, glow = 0.6, bands, hub, pointer, wedges, soil = 0, lanes = [] }: World): void {
    const gl = this.#gl;
    gl.bindVertexArray(this.#plain);
    const at = this.#use("world", view);
    gl.uniform3f(at("disc"), x, y, r);
    gl.uniform3f(at("tint"), ...tint);
    gl.uniform4f(at("look"), edge, reach, glow, alpha);
    gl.uniform3f(at("pointer"), pointer?.x ?? -9999, pointer?.y ?? -9999, 0);
    gl.uniform4f(at("hub"), hub ?? 0, 0, 0, hub === undefined ? 0 : 1);
    gl.uniform1f(at("soil"), wedges ? soil : 0);
    if (wedges && soil > 0) {
      const list = new Float32Array(32).fill(99);
      for (const [k, { turn, color }] of wedges.slice(0, 8).entries()) list.set([turn, ...color], k * 4);
      gl.uniform4fv(at("wedges"), list);
    }
    const lit = new Float32Array(16);
    for (const [k, lane] of lanes.slice(0, 4).entries()) lit.set([lane.turn, lane.wide, lane.lit], k * 4);
    gl.uniform4fv(at("lanes"), lit);
    this.#bands(at, bands);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  #bands(at: Program["at"], bands: World["bands"]): void {
    const gl = this.#gl;
    const [own, marks, lit, colors] = [new Float32Array(16), new Float32Array(16), new Float32Array(8), new Float32Array(12)];
    for (const [k, { from, to, part, alpha: seen, phase, step, mark, hover, blur = 0, color }] of bands.slice(0, 4).entries()) {
      own.set([from, to, part?.[0] ?? 1, seen], k * 4);
      // Only what is left of the phase counts, so that no number grows large.
      marks.set([step, phase - Math.floor(phase / (step * 5)) * step * 5, mark, part?.[1] ?? 0], k * 4);
      lit.set([hover, blur / step], k * 2);
      colors.set(color, k * 3);
    }
    gl.uniform4fv(at("bands"), own);
    gl.uniform4fv(at("marks"), marks);
    gl.uniform2fv(at("lit"), lit);
    gl.uniform3fv(at("colors"), colors);
  }

  get isLost(): boolean {
    return this.#gl.isContextLost();
  }

  leave(): void {
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** The circles inside and outside of which a round world is seen, as four numbers each. */
function clipsOf(ball: Ball | null): Float32Array {
  const clips = new Float32Array(32);
  const all = [...(ball?.within ?? []).map((disc) => [...disc, 1]), ...(ball?.without ?? []).map((disc) => [...disc, -1])];
  for (const [k, clip] of all.slice(0, 8).entries()) clips.set(clip, k * 4);
  return clips;
}
