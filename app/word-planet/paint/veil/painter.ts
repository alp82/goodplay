import type { Covers } from "../covers.ts";
import type { Ball } from "../looks.ts";
import { makeProgram, type Many, type Program } from "../programs.ts";
import { BIRDS_F, BIRDS_V, FLOCKS, PLATE_F, PLATE_V } from "./bird-shaders.ts";
import { Flocks } from "./flocks.ts";
import { noiseOf } from "./noise.ts";

/** A cover as it is seen: where, and how wide. */
export interface Seen {
  x: number;
  y: number;
  w: number;
}
/** How much of each cover is hidden, and where the hand is. The painter asks for it and knows nothing of words. */
export interface Hiding {
  readonly calm: boolean;
  /** Where the hand is, how near from 0 to 1, and how fast from 0 to 1. */
  readonly hand: { x: number; y: number; is: number; fast: number };
  /** The great flock of all covers that open at once: how far it has come, from the wall at 0 to out of sight at 1. */
  readonly flock: number;
  /** 0 for a cover that is all hidden, and 1 for one like any other. */
  openness(secret: number, game: number, seen: Seen): number;
  /** Four numbers behind those of the cover: how open it is, which flock it has and how that leaves, and where it was touched. */
  write(data: Float32Array, at: number, secret: number, game: number): void;
}
interface View {
  wide: number;
  tall: number;
  ratio: number;
  now: number;
}

/** Of the numbers of a cover: how wide it is, how open, and its flock. */
const [WIDE, OPEN, SEED] = [2, 21, 22];
/** Longer than this a picture takes only where birds are too many, in milliseconds. */
const [SLOW, WELL] = [18.8, 18];
/** So many birds there may be in the sky at once. */
const SKY = 24000;

/** Draws the covers that hide something, and the starlings on them. Until the first one comes, nothing of it is made. */
export class VeilPainter {
  readonly #gl: WebGL2RenderingContext;
  readonly #many: Many;
  readonly #covers: Covers;
  readonly #plate: Program;
  readonly #birds: Program;
  readonly #noise: WebGLTexture;
  readonly #flocks: Flocks;
  /** Which sizes of painted flocks were seen in the last picture. All of them are painted once in the beginning. */
  readonly #sizes = [true, true, true];
  /** How many of all birds fly, from 0.2 to 1. What a device can do is found out while they do. */
  #share = matchMedia("(pointer: coarse)").matches ? 0.6 : 1;
  /** How long a picture takes. */
  #pace = 16;
  #isMoving = false;
  /** Of how many covers the great flock is made. */
  #crowd = 1;

  constructor(gl: WebGL2RenderingContext, many: Many, covers: Covers) {
    [this.#gl, this.#many, this.#covers] = [gl, many, covers];
    [this.#plate, this.#birds] = [makeProgram(gl, PLATE_V, PLATE_F), makeProgram(gl, BIRDS_V, BIRDS_F)];
    this.#noise = noiseOf(gl);
    this.#flocks = new Flocks(gl, this.#noise);
  }

  /** Once in every picture, before anything is drawn. */
  begin(now: number, since: number, { calm, flock }: Hiding): void {
    if (flock === 0 || flock === 1) this.#crowd = 1;
    this.#keepUp(since);
    this.#flocks.paint(clock(now, calm), this.#sizes);
    this.#sizes.fill(false);
  }
  /** Too slow while birds fly: fewer of them, and at once. Back again little by little, when nothing moves. */
  #keepUp(since: number): void {
    if (since >= 50) return;
    this.#pace += (since - this.#pace) * 0.18;
    if (this.#isMoving && this.#pace > SLOW) [this.#share, this.#pace] = [Math.max(0.2, this.#share * 0.68), 15];
    else if (!this.#isMoving && this.#pace < WELL) this.#share = Math.min(1, this.#share + since / 120000);
    this.#isMoving = false;
  }

  /** Those that move come last, so that whatever flies off lies over all others. */
  sort(from: number, to: number): void {
    const { data, each } = this.#many;
    let last = to - 1;
    for (let k = to - 1; k >= from; k -= 1) {
      if (data[k * each + OPEN] === 0) continue;
      if (k !== last) {
        const [own, other] = [data.slice(k * each, (k + 1) * each), data.slice(last * each, (last + 1) * each)];
        data.set(other, k * each);
        data.set(own, last * each);
      }
      last -= 1;
    }
  }

  draw(view: View, { from, to, ball }: { from: number; to: number; ball: Ball | null }, hiding: Hiding, clips: Float32Array): void {
    const gl = this.#gl;
    this.#ready(this.#plate, { view, ball, hiding, clips });
    this.#many.ready(from);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.#many.corners, to - from);
    if (hiding.calm) return;
    this.#ready(this.#birds, { view, ball, hiding, clips });
    this.#fly(from, to, view.ratio);
  }
  #ready({ own, at }: Program, { view: { wide, tall, ratio, now }, ball, hiding: { calm, hand, flock }, clips }: { view: View; ball: Ball | null; hiding: Hiding; clips: Float32Array }): void {
    const gl = this.#gl;
    gl.useProgram(own);
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform3f(at("ball"), ball?.x ?? 0, ball?.y ?? 0, ball?.r ?? 0);
    gl.uniform1f(at("round"), ball ? (ball.round ?? 1) : 0);
    gl.uniform4fv(at("clips"), clips);
    gl.uniform1f(at("T"), clock(now, calm));
    gl.uniform4f(at("hand"), hand.x, hand.y, hand.is, hand.fast);
    gl.uniform1f(at("calm"), calm ? 1 : 0);
    gl.uniform1f(at("share"), this.#share);
    gl.uniform2f(at("flock"), flock, 0);
    const { small, middle, sharp, large } = this.#covers;
    const pictures = [["small", small.texture], ["middle", middle.texture], ["sharp", sharp.texture], ["large", large.texture], ["flocks", this.#flocks.flocks]] as const;
    for (const [k, [name, texture]] of pictures.entries()) this.#picture(at(name), k, gl.TEXTURE_2D_ARRAY, texture);
    this.#picture(at("noise"), 5, gl.TEXTURE_2D, this.#noise);
    this.#picture(at("lids"), 6, gl.TEXTURE_2D, this.#flocks.lids);
    gl.activeTexture(gl.TEXTURE0);
  }
  #picture(at: WebGLUniformLocation | null, k: number, kind: number, texture: WebGLTexture): void {
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0 + k);
    gl.bindTexture(kind, texture);
    gl.uniform1i(at, k);
  }

  /** Birds only for those covers where something moves, and few for those whose birds are all in the great flock. */
  #fly(from: number, to: number, ratio: number): void {
    const { data, each } = this.#many;
    let together = 0;
    for (let k = from; k < to; k += 1) {
      const sees = data[k * each + WIDE]! * ratio;
      this.#sizes[sees > 170 ? 2 : sees > 90 ? 1 : 0] = true;
      if (data[k * each + SEED]! % 4 >= 2) together += 1;
    }
    this.#crowd = Math.max(this.#crowd, together);
    for (let k = from; k < to; ) {
      const flies = this.#fliesOf(k);
      let end = k + 1;
      let most = data[k * each + WIDE]!;
      while (end < to && this.#fliesOf(end) === flies) most = Math.max(most, data[each * end++ + WIDE]!);
      if (flies !== "none") this.#some(k, end - k, { flies, sees: most * ratio });
      k = end;
    }
  }
  /** "all" may need each of its birds, "leaves" goes with all others, and "left" has gone with them. */
  #fliesOf(k: number): "none" | "all" | "leaves" | "left" {
    const { data, each } = this.#many;
    const [open, seed] = [data[k * each + OPEN]!, data[k * each + SEED]!];
    const isNear = seed >= 4;
    if (open <= 0) return isNear ? "all" : "none";
    if (seed % 4 < 2) return "all";
    return open > 0.6 ? "left" : isNear ? "all" : "leaves";
  }
  #some(from: number, count: number, { flies, sees }: { flies: "all" | "leaves" | "left"; sees: number }): void {
    const gl = this.#gl;
    const { at } = this.#birds;
    this.#isMoving = true;
    this.#many.ready(from, true);
    const many = FLOCKS.sizes[sees > 195 ? 2 : sees > 110 ? 1 : 0]!;
    // As many as fill the sky without hiding it.
    const crowd = Math.min(0.6, (SKY * this.#share ** 0.8) / this.#crowd / many);
    gl.uniform1f(at("crowd"), crowd);
    gl.uniform1i(at("eyes"), 0);
    const part = { all: 1, leaves: this.#share * 0.45, left: crowd * 1.16 }[flies];
    gl.drawArraysInstanced(gl.POINTS, 0, Math.min(many, Math.ceil(many * part)), count);
    if (flies === "left") return;
    gl.uniform1i(at("eyes"), 1);
    gl.drawArraysInstanced(gl.POINTS, 0, FLOCKS.perch, count);
  }
}
/** In seconds. Without movement the wind stands still. */
const clock = (now: number, calm: boolean): number => (calm ? 11 : (now / 1000) % 3600);
