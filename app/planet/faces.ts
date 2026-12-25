import { COVERS_AT_ONCE, OTHER_MAP, readCovers } from "../../core/planet/address.ts";
import { TIERS } from "../../core/planet/grid.ts";
import { bring, Refused } from "./bring.ts";

/** So many requests go out together, and so many covers reach the graphics card for each frame. */
const [TOGETHER, EACH_FRAME] = [3, 24];
/** Milliseconds until covers that didn't come are asked for again, twice as long each time. */
const PAUSE = 2_000;
/** Milliseconds until one that the site doesn't have yet is asked for again. */
const LACKS = 30_000;
/** Milliseconds between two times that the smaller copies of the picture are made, which takes a moment. */
const SMOOTH_AFTER = 160;

interface Slot {
  place: number;
  isThere: boolean;
}

/**
 * The covers of what was found, all in one picture on the graphics card. The
 * sheets have neighbours beside each other, and what somebody looks for comes
 * from all over the planet: a thousand games would need nearly every sheet.
 */
export class Faces {
  readonly #gl: WebGL2RenderingContext;
  readonly #map: string;
  readonly #tier: 1 | 2;
  readonly #columns: number;
  readonly #rows: number;
  readonly size: { width: number; height: number; cover: readonly [wide: number, tall: number] };
  #texture: WebGLTexture | null = null;
  readonly #slots = new Map<number, Slot>();
  readonly #free: number[] = [];
  #came: [index: number, image: ImageBitmap][] = [];
  #wanted: number[] = [];
  /** Those that the site doesn't have yet. They keep their places, so that nobody asks again and again. */
  readonly #lacking = new Set<number>();
  #loading = 0;
  #failed = 0;
  #waitsUntil = 0;
  #isClosed = false;
  #isRough = false;
  #smoothedAt = 0;
  #ready: Uint32Array | null = null;
  onCome: () => void = () => {};
  /** Called when the server numbers the games in another way by now. */
  onOther: () => void = () => {};

  constructor(gl: WebGL2RenderingContext, map: string, tier: 1 | 2, [columns, rows]: readonly [number, number]) {
    [this.#gl, this.#map, this.#tier, this.#columns, this.#rows] = [gl, map, tier, columns, rows];
    const { width, height } = TIERS[tier]!;
    this.size = { width: columns * width, height: rows * height, cover: [width, height] };
    this.#free = Array.from({ length: columns * rows }, (_, place) => place).reverse();
  }

  get room(): number {
    return this.#columns * this.#rows;
  }
  get texture(): WebGLTexture | null {
    return this.#texture;
  }
  /** Whether something that is wanted won't come soon. */
  get lacks(): boolean {
    return this.#failed > 0 || this.#lacking.size > 0;
  }
  /** Whether something is on its way. */
  get isBusy(): boolean {
    return this.#loading > 0 || this.isWaiting;
  }
  /** Whether something waits for the next frame. */
  get isWaiting(): boolean {
    return this.#came.length > 0 || this.#isRough;
  }

  /** What somebody looks at now, the best first. What was asked for before stays as long as there is room. */
  want(indexes: readonly number[]): void {
    this.#wanted = indexes.slice(0, this.room);
    this.#ask();
  }

  /** Those that are there, as the shaders read them: the number of each, and its place. */
  get ready(): Uint32Array {
    this.#ready ??= Uint32Array.from([...this.#slots].flatMap(([index, { place, isThere }]) => (isThere ? [index, (place % this.#columns) | (Math.floor(place / this.#columns) << 8)] : [])));
    return this.#ready;
  }

  #placeFor(index: number, wanted: Set<number>): boolean {
    let place = this.#free.pop();
    if (place === undefined) {
      // The one that has been there for the longest, and that nobody looks for now.
      for (const [other, slot] of this.#slots) {
        if (!slot.isThere || wanted.has(other)) continue;
        this.#slots.delete(other);
        place = slot.place;
        break;
      }
    }
    if (place === undefined) return false;
    this.#slots.set(index, { place, isThere: false });
    return true;
  }

  #ask(): void {
    if (this.#isClosed || performance.now() < this.#waitsUntil) return;
    const wanted = new Set(this.#wanted);
    while (this.#loading < TOGETHER) {
      const next = this.#wanted.filter((index) => !this.#slots.has(index)).slice(0, COVERS_AT_ONCE).filter((index) => this.#placeFor(index, wanted));
      if (next.length === 0) return;
      this.#ready = null;
      this.#loading += 1;
      void this.#bring(next);
    }
  }

  async #bring(indexes: number[]): Promise<void> {
    const body = JSON.stringify({ map: this.#map, tier: this.#tier, who: indexes });
    const covers = await bring("/planet/covers", { method: "POST", body, headers: { "Content-Type": "application/json" } }).then(async (response) => readCovers(await response.arrayBuffer())).catch((error: unknown) => {
      if (!this.#isClosed && error instanceof Refused && error.status === OTHER_MAP) this.onOther();
      return null;
    });
    const images = await Promise.all((covers ?? []).map((bytes) => (bytes.length > 0 ? createImageBitmap(new Blob([bytes], { type: "image/webp" })).catch(() => null) : null)));
    this.#loading -= 1;
    if (this.#isClosed) return images.forEach((image) => image?.close());
    if (!covers) {
      for (const index of indexes) this.#letGo(index);
      const pause = PAUSE * 2 ** Math.min(this.#failed, 6);
      this.#failed += 1;
      this.#waitsUntil = performance.now() + pause;
      setTimeout(() => this.#ask(), pause + 20);
    } else this.#failed = 0;
    for (const [at, image] of images.entries()) {
      if (image) this.#came.push([indexes[at]!, image]);
      else this.#lack(indexes[at]!);
    }
    this.#ask();
    this.onCome();
  }

  #lack(index: number): void {
    if (this.#lacking.size === 0) setTimeout(() => this.#askAgain(), LACKS);
    this.#lacking.add(index);
  }

  #askAgain(): void {
    for (const index of this.#lacking) this.#letGo(index);
    this.#lacking.clear();
    this.#ask();
  }

  #letGo(index: number): void {
    const slot = this.#slots.get(index);
    if (!slot) return;
    this.#slots.delete(index);
    this.#free.push(slot.place);
  }

  /** At the beginning of each frame. */
  unpack(now: number): void {
    if (!this.isWaiting) return;
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, (this.#texture ??= this.#newTexture()));
    for (const [index, image] of this.#came.splice(0, EACH_FRAME)) {
      const slot = this.#slots.get(index);
      if (slot) {
        const [wide, tall] = this.size.cover;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, (slot.place % this.#columns) * wide, Math.floor(slot.place / this.#columns) * tall, gl.RGB, gl.UNSIGNED_BYTE, image);
        slot.isThere = true;
        this.#isRough = true;
      }
      image.close();
    }
    this.#ready = null;
    if (this.#came.length > 0 && now - this.#smoothedAt < SMOOTH_AFTER) return;
    gl.generateMipmap(gl.TEXTURE_2D);
    this.#isRough = false;
    this.#smoothedAt = now;
  }

  #newTexture(): WebGLTexture {
    const gl = this.#gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 3, gl.RGB8, this.size.width, this.size.height);
    // Covers come one by one, and Firefox would first empty the whole picture for the first of them, slowly and with a warning.
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  close(): void {
    this.#isClosed = true;
    for (const [, image] of this.#came) image.close();
    this.#came = [];
  }
}
