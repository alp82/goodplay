import { GROUPS, type Place } from "../../groups.ts";
import type { Pass } from "../../paint/glass.ts";
import { type Program, programSoon } from "../../paint/programs.ts";
import { INKS } from "../colors.ts";
import type { Kit } from "../later.ts";
import { type Outline, outlineOf } from "./outline.ts";
import list from "./sheets.json";

/** What a sign does: it comes, stays and goes. */
export type Part = "come" | "stay" | "go";
/** One sheet as `draw.mjs` made it: how large a picture is, where its foot lies on it, from which step to which one each part goes, and which picture a step shows. */
export interface Sheet {
  area: Place;
  groups: string[];
  w: number;
  h: number;
  x: number;
  y: number;
  cols: number;
  fps: number;
  parts: Record<Part, readonly [first: number, last: number]>;
  order: number[];
}
export const SHEETS = list as unknown as Record<string, Sheet>;
const FILES = import.meta.glob<string>("./*.webp", { eager: true, query: "?url&no-inline", import: "default" });
const NAMES = new Map(GROUPS.flatMap(([, groups]) => groups.map(({ en, name }) => [en, name] as const)));
const SHEET_OF = new Map(Object.entries(SHEETS).flatMap(([sheet, { groups }]) => groups.map((group) => [NAMES.get(group), sheet] as const)));
/** The sheet of a group's sign. */
export const sheetOf = (group: string): string | undefined => SHEET_OF.get(group);

/** So many sheets stay with the graphics side. The one that nobody has asked for longest goes first. */
const KEPT = 20;
/** One that didn't come is asked for again after so many milliseconds, if somebody still needs it. */
const AGAIN = 30_000;

/** One picture of a sheet: its foot stands at that place of the window, and `cell` is how large its pixels are there. */
export interface Picture {
  name: string;
  step: number;
  x: number;
  y: number;
  cell: number;
  /** How much of it is there, from 0 to 1. */
  seen: number;
}

/** What the graphics side has of a sheet, and the outline of its sign as it stands. */
interface Drawn {
  texture: WebGLTexture;
  outline: Outline;
}
/** That of a sign as it stands. */
function outlined(name: string, image: ImageBitmap): Outline {
  const { w, h, cols, order, parts } = SHEETS[name]!;
  const picture = order[parts.stay[0]]!;
  const paper = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  if (!paper) throw new Error("No paper");
  paper.drawImage(image, (picture % cols) * w, Math.floor(picture / cols) * h, w, h, 0, 0, w, h);
  return outlineOf(paper.getImageData(0, 0, w, h).data, SHEETS[name]!);
}

const V = `#version 300 es
uniform vec2 screen; uniform vec4 box; uniform vec3 foot; out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * box.zw; vec2 p = (at - foot.xy) * foot.z;
  vec2 q = box.xy + p; gl_Position = vec4(q.x / screen.x * 2. - 1., 1. - q.y / screen.y * 2., 0., 1.);
}`;
/** Red and green are how much of the area's two colors there is, blue how much white, and what is left is the night. */
const F = `#version 300 es
precision highp float; in vec2 at; uniform sampler2D sheet; uniform vec2 from; uniform vec3 a; uniform vec3 b; uniform float seen; uniform float quarter; out vec4 color;
vec4 inked(vec2 p) {
  vec4 t = texelFetch(sheet, ivec2(from + floor(p)), 0);
  vec3 c = a * t.r + b * t.g + pow(vec3(t.b), vec3(1.3, 1.5, 1.)) + vec3(.0902, .0667, .1216) * (1. - max(t.r, max(t.g, t.b)));
  return vec4(min(c, 1.), 1.) * t.a;
}
void main() {
  vec2 q = vec2(quarter, -quarter);
  color = (inked(at + q.xx) + inked(at + q.xy) + inked(at + q.yx) + inked(at + q.yy)) * .25 * seen;
}`;

/**
 * The sheets of the signs: fetches them before they are needed and draws pictures of them. A pixel of a sheet is always a whole number of pixels of the screen and stands on whole ones. On a phone with very fine ones it may be one and a half, and then shares the one between.
 * As long as one doesn't come its group has no sign.
 */
export class Sheets implements Pass {
  /** Those that were asked for, the last one first. */
  readonly #asked: string[] = [];
  readonly #came = new Map<string, ImageBitmap>();
  readonly #drawn = new Map<string, Drawn>();
  /** When one of them didn't come. */
  readonly #failed = new Map<string, number>();
  readonly #gone: WebGLTexture[] = [];
  readonly #pictures: Picture[] = [];
  #made: { program: () => Program | null; shape: WebGLVertexArrayObject } | null = null;
  readonly #bring: Kit["bring"];

  readonly #wake: Kit["wake"];
  constructor(bring: Kit["bring"], wake?: Kit["wake"]) {
    this.#wake = wake;
    this.#bring = bring;
  }

  ask(name: string): void {
    const at = this.#asked.indexOf(name);
    if (at === 0 || performance.now() - (this.#failed.get(name) ?? -AGAIN) < AGAIN) return;
    if (at > 0) this.#asked.splice(at, 1);
    this.#asked.unshift(name);
    if (at < 0) void this.#get(name);
    while (this.#asked.length > KEPT) this.#forget(this.#asked.pop()!);
  }
  async #get(name: string): Promise<void> {
    try {
      const response = await this.#bring(FILES[`./${name}.webp`]!);
      // They are shares of colors, so nothing may adjust them.
      const image = await createImageBitmap(await response.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      if (this.#asked.includes(name)) this.#came.set(name, image);
      else image.close();
      this.#wake?.();
    } catch {
      this.#failed.set(name, performance.now());
      const at = this.#asked.indexOf(name);
      if (at >= 0) this.#asked.splice(at, 1);
    }
  }
  #forget(name: string): void {
    this.#came.get(name)?.close();
    this.#came.delete(name);
    const drawn = this.#drawn.get(name);
    if (drawn) this.#gone.push(drawn.texture);
    this.#drawn.delete(name);
  }
  has(name: string): boolean {
    return this.#drawn.has(name) || this.#came.has(name);
  }
  /** That sheet, as soon as the graphics side has it. */
  drawn(name: string): Drawn | undefined {
    return this.#drawn.get(name);
  }

  begin(): void {
    this.#pictures.length = 0;
  }
  put(picture: Picture): void {
    this.#pictures.push(picture);
  }
  /** Whether there is anything to draw, or to hand over to the graphics side. */
  get isBusy(): boolean {
    return this.#pictures.length > 0 || this.#came.size > 0;
  }

  draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1]): void {
    const { program, shape } = (this.#made ??= { program: programSoon(gl, V, F), shape: gl.createVertexArray() });
    const built = program();
    if (!built) return;
    const { own, at } = built;
    while (this.#gone.length > 0) gl.deleteTexture(this.#gone.pop()!);
    // One in each picture, so that none takes long.
    const [next] = this.#came;
    if (next) this.#brings(gl, ...next);
    gl.bindVertexArray(shape);
    gl.useProgram(own);
    gl.uniform2f(at("screen"), Math.round(wide * ratio), Math.round(tall * ratio));
    gl.uniform1i(at("sheet"), 0);
    gl.activeTexture(gl.TEXTURE0);
    for (const { name, step, x, y, cell, seen } of this.#pictures) {
      const texture = this.#drawn.get(name)?.texture;
      if (!texture) continue;
      const { w, h, x: footX, y: footY, cols, order, area } = SHEETS[name]!;
      const [k, [a, b]] = [order[step]!, INKS[area]];
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform4f(at("box"), Math.round(x * ratio), Math.round(y * ratio), w, h);
      const large = Math.max(1, Math.round(cell * ratio * 2) / 2);
      gl.uniform3f(at("foot"), footX, footY, large);
      gl.uniform1f(at("quarter"), 0.25 / large);
      gl.uniform2f(at("from"), (k % cols) * w, Math.floor(k / cols) * h);
      gl.uniform3f(at("a"), ...a);
      gl.uniform3f(at("b"), ...b);
      gl.uniform1f(at("seen"), seen);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  #brings(gl: WebGL2RenderingContext, name: string, image: ImageBitmap): void {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, image.width, image.height);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST);
    const outline = outlined(name, image);
    image.close();
    this.#came.delete(name);
    this.#drawn.set(name, { texture, outline });
  }
}
