import { PLANET } from "../../core/planet/address.ts";
import { bring, Refused } from "./bring.ts";

/** A picture that is on its way to the graphics card, or there. */
interface Picture {
  texture: WebGLTexture | null;
  usedAt: number;
  /** When it came, in milliseconds. */
  since: number;
  /** How often it didn't come, and from when on it is worth another try. */
  failed: number;
  again: number;
}

/** So many requests go out together. The nearest ones are asked for first, and somebody who flies on needs others. */
const TOGETHER = 6;
/** Milliseconds until a picture that didn't come is asked for again, twice as long each time. A phone loses its network now and then. */
const PAUSE = 1_000;

/**
 * The pictures on the graphics card. It gets one of them for each frame, so
 * that no frame waits for several, and those that nobody has looked at for the
 * longest go when there are too many.
 */
export class Album {
  readonly #gl: WebGL2RenderingContext;
  readonly #pictures = new Map<string, Picture>();
  readonly #came: [Picture, ImageBitmap][] = [];
  #loading = 0;
  #frame = 0;
  #isClosed = false;
  /** Called when one has arrived, because somebody has to draw it. */
  onCome: () => void = () => {};
  /** Called when the server has no such sheet any more. It has made others by now. */
  onOther: () => void = () => {};

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
  }

  /** The texture once it is there. Until then it is on its way, if there is room for one more and somebody `asks` for it. */
  get(address: string, asks = true): Picture | null {
    const picture = this.#pictures.get(address);
    if (!asks && !picture?.texture) return null;
    if (!picture || (picture.failed > 0 && performance.now() > picture.again)) {
      if (this.#loading < TOGETHER) void this.#bring(address, picture?.failed);
      return null;
    }
    picture.usedAt = this.#frame;
    return picture.texture ? picture : null;
  }

  async #bring(address: string, failed = 0): Promise<void> {
    this.#loading += 1;
    const picture: Picture = { texture: null, usedAt: this.#frame, since: 0, failed: 0, again: 0 };
    this.#pictures.set(address, picture);
    const image = await bring(address).then(async (response) => createImageBitmap(await response.blob())).catch((error: unknown) => {
      if (!this.#isClosed && error instanceof Refused && error.status === 404 && address.startsWith(`${PLANET}/`)) this.onOther();
      return null;
    });
    this.#loading -= 1;
    if (this.#isClosed) return image?.close();
    if (image) this.#came.push([picture, image]);
    else {
      picture.failed = failed + 1;
      const pause = PAUSE * 2 ** Math.min(failed, 5);
      picture.again = performance.now() + pause;
      // Nothing may move by then, and nobody would ask.
      setTimeout(() => this.#isClosed || this.onCome(), pause + 20);
    }
    this.onCome();
  }

  /** Whether something is on its way. */
  get isBusy(): boolean {
    return this.#loading > 0 || this.isWaiting;
  }
  /** Whether something waits for the next frame. */
  get isWaiting(): boolean {
    return this.#came.length > 0;
  }

  /** At the beginning of each frame. */
  unpack(now: number): void {
    this.#frame += 1;
    const next = this.#came.shift();
    if (!next) return;
    const [picture, image] = next;
    const gl = this.#gl;
    picture.texture = gl.createTexture();
    picture.since = now;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // In a much smaller copy of a whole sheet its covers would run into each other.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    image.close();
  }

  /** At the end of each frame. */
  tidy(most: number): void {
    if (this.#pictures.size <= most) return;
    const old = [...this.#pictures].filter(([, { texture, failed, usedAt }]) => (texture || failed > 0) && usedAt < this.#frame - 2).toSorted((a, b) => a[1].usedAt - b[1].usedAt);
    for (const [address, { texture }] of old.slice(0, this.#pictures.size - most)) {
      this.#gl.deleteTexture(texture);
      this.#pictures.delete(address);
    }
  }

  close(): void {
    this.#isClosed = true;
    for (const [, image] of this.#came) image.close();
  }
}
