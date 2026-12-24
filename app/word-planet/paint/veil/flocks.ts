import { makeProgram, type Program } from "../programs.ts";
import { FLOCKS, SHEET_F, SHEET_V } from "./bird-shaders.ts";

/** How many times each sheet is halved. */
const LEVELS = 6;
const LID = [384, 240] as const;
const ALL = FLOCKS.kinds * FLOCKS.sizes.length;

/**
 * Painted flocks. A few different ones of three sizes, that all resting covers show pieces of.
 * The wind goes through them too: in every second picture one of them is painted anew, so however many covers there are, they cost as much as one.
 */
export class Flocks {
  readonly flocks: WebGLTexture;
  readonly lids: WebGLTexture;
  readonly #gl: WebGL2RenderingContext;
  readonly #noise: WebGLTexture;
  readonly #program: Program;
  readonly #plain: WebGLVertexArrayObject;
  readonly #frames: [WebGLFramebuffer, WebGLFramebuffer];
  #isPainted = false;
  #turn = 0;

  constructor(gl: WebGL2RenderingContext, noise: WebGLTexture) {
    [this.#gl, this.#noise] = [gl, noise];
    this.#program = makeProgram(gl, SHEET_V, SHEET_F);
    this.#plain = gl.createVertexArray();
    this.#frames = [gl.createFramebuffer(), gl.createFramebuffer()];
    gl.activeTexture(gl.TEXTURE0);
    this.flocks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.flocks);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, LEVELS, gl.RGBA8, FLOCKS.wide, FLOCKS.tall, ALL);
    this.lids = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.lids);
    gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, ...LID);
    for (const kind of [gl.TEXTURE_2D_ARRAY, gl.TEXTURE_2D]) {
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
  }

  /** Before anything else is drawn: all of them the first time, and then one of the sizes that were in sight. */
  paint(T: number, sizes: boolean[]): void {
    if (!sizes.includes(true)) return;
    const isFirst = !this.#isPainted;
    this.#isPainted = true;
    this.#turn += 1;
    if (!isFirst && this.#turn % 2 === 1) return;
    const gl = this.#gl;
    const { own, at } = this.#program;
    gl.useProgram(own);
    gl.bindVertexArray(this.#plain);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#noise);
    gl.uniform1i(at("noise"), 0);
    gl.uniform1f(at("T"), T);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    const all = Array.from({ length: ALL }, (_, k) => k);
    const seen = all.filter((k) => sizes[Math.floor(k / FLOCKS.kinds)] || sizes[Math.floor(k / FLOCKS.kinds) + 1]);
    for (const layer of isFirst ? all : [seen[(this.#turn / 2) % seen.length]!]) this.#flock(layer);
    if (isFirst || this.#turn % 4 === 0) this.#lid();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  #flock(layer: number): void {
    const gl = this.#gl;
    const { at } = this.#program;
    const { kinds, sizes, wide, tall } = FLOCKS;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#frames[0]);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.flocks, 0, layer);
    gl.viewport(0, 0, wide, tall);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const many = sizes[Math.floor(layer / kinds)]!;
    gl.uniform1i(at("eyes"), 0);
    gl.uniform1f(at("kind"), layer % kinds);
    gl.uniform1i(at("many"), many);
    gl.uniform2f(at("wide"), wide, tall);
    gl.drawArrays(gl.POINTS, 0, many);
    // Its smaller pictures, for this one alone.
    for (let level = 1; level < LEVELS; level += 1) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.#frames[0]);
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.flocks, level - 1, layer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.#frames[1]);
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.flocks, level, layer);
      gl.blitFramebuffer(0, 0, wide >> (level - 1), tall >> (level - 1), 0, 0, wide >> level, tall >> level, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
  }

  #lid(): void {
    const gl = this.#gl;
    const { at } = this.#program;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#frames[1]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.lids, 0);
    gl.viewport(0, 0, ...LID);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(at("eyes"), 1);
    gl.uniform2f(at("wide"), ...LID);
    gl.drawArrays(gl.POINTS, 0, FLOCKS.perch);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.lids);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
}
