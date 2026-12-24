import { planetFile } from "../../core/planet/address.ts";
import { TIERS } from "../../core/planet/grid.ts";
import { Album } from "./album.ts";
import { Camera, type View } from "./camera.ts";
import { dot, type Ground, halfOf, pointOf, type Sheet } from "./ground.ts";
import { COVER_COLORS, COVERS, program, SKY, SKY_COLORS, TABLE, uniformsOf } from "./shaders.ts";

/** A sheet of each tier is brought once a cover is so many real pixels high. */
const FROM = [0, 34, 92];
/** From here on a cover has a picture of its own. */
const FROM_OWN = 214;
/** Found covers are looked at from far away, too, and get sharper pictures while there are no more than this. */
const FEW_FOUND = 240;
const TINT = [0.33, 0.23, 0.5] as const;
/** Milliseconds in which colors turn into pictures. */
const APPEARS = 320;
/** A little higher for each tier, so that the sharper cover is in front. */
const LIFT = 0.0004;

interface Limits {
  /** Sheets that are drawn at once, by tier. */
  sheets: number[];
  own: number;
  pictures: number;
}
const LARGE: Limits = { sheets: [400, 60, 30], own: 60, pictures: 420 };
/** A phone has less memory, and less room to fill. */
const SMALL: Limits = { sheets: [400, 26, 14], own: 20, pictures: 220 };

/** Draws all covers on the planet: plain colors at first, then a small picture for each, and sharper ones for what is near. */
export class Globe extends Camera {
  readonly canvas: HTMLCanvasElement;
  readonly land: Ground;
  /** From 0 to 1 while all of them come together. */
  landed = 1;
  /** Below names the covers step back a little. */
  dim = 1;
  /** Up to two covers that are pointed at, and how much. */
  readonly risen: [number, number, number, number] = [-1, 0, -1, 0];
  /** From 0 to 1 while everything that wasn't found steps back. */
  searching = 0;
  /** Found covers are at least so many pixels high. */
  leastFound = 0;
  /** Where somebody is flying to. What they only pass on the way is not asked for. */
  heading: View | null = null;
  readonly album: Album;
  readonly #gl: WebGL2RenderingContext;
  readonly #covers: WebGLProgram;
  readonly #sky: WebGLProgram;
  readonly #cover: (name: string) => WebGLUniformLocation | null;
  readonly #air: (name: string) => WebGLUniformLocation | null;
  readonly #who: WebGLBuffer[];
  readonly #tables: WebGLTexture[];
  readonly #limits: Limits;
  /** The numbers of the covers that were found, or null when nobody looks for any. */
  #found: Set<number> | null = null;
  #foundSheets: Set<number>[] = [];
  #now = 0;
  isAppearing = false;
  imageOf: (index: number) => string | null = () => null;

  constructor(canvas: HTMLCanvasElement, ground: Ground) {
    super();
    this.canvas = canvas;
    this.land = ground;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("There is no WebGL");
    this.#gl = gl;
    this.album = new Album(gl);
    this.#limits = Math.min(innerWidth, innerHeight) < 600 ? SMALL : LARGE;
    this.#covers = program(gl, COVERS, COVER_COLORS);
    this.#sky = program(gl, SKY, SKY_COLORS);
    this.#cover = uniformsOf(gl, this.#covers);
    this.#air = uniformsOf(gl, this.#sky);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(1, 1);
    this.#who = ground.tiers.map(({ who }) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, who, gl.STATIC_DRAW);
      return buffer;
    });
    const { games, places } = ground;
    const looks = new Uint8Array(games.ids.length * 4);
    for (let index = 0; index < games.ids.length; index += 1) looks.set([...games.colors.subarray(index * 3, index * 3 + 3), games.peaks[index]!], index * 4);
    this.#tables = [this.#table(places), this.#table(looks), this.#table(new Uint8Array(games.ids.length * 4))];
  }

  /** A list that the shaders can read, four numbers for each game. */
  #table(values: Float32Array | Uint8Array, into: WebGLTexture = this.#gl.createTexture()): WebGLTexture {
    const gl = this.#gl;
    const rows = Math.ceil(values.length / 4 / TABLE);
    gl.bindTexture(gl.TEXTURE_2D, into);
    if (values instanceof Float32Array) {
      const whole = new Float32Array(rows * TABLE * 4);
      whole.set(values);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TABLE, rows, 0, gl.RGBA, gl.FLOAT, whole);
    } else {
      const whole = new Uint8Array(rows * TABLE * 4);
      whole.set(values);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TABLE, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, whole);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return into;
  }

  /** Lets these stand out. With null nobody looks for any, and they fade back by themselves. */
  find(found: number[] | null): void {
    this.#found = found && new Set(found);
    if (!found) return;
    const lights = new Uint8Array(this.land.games.ids.length * 4);
    for (const index of found) lights[index * 4] = 255;
    this.#gl.activeTexture(this.#gl.TEXTURE0);
    this.#table(lights, this.#tables[2]!);
    this.#foundSheets = this.land.tiers.map(({ sheets, who }) => new Set(found.length > FEW_FOUND ? [] : sheets.flatMap(({ from, count }, sheet) => {
      for (let at = from; at < from + count; at += 1) if (this.#found?.has(who[at * 2]!)) return [sheet];
      return [];
    })));
  }

  get found(): Iterable<number> {
    return this.#found ?? [];
  }

  /** How high a cover is on the screen, in pixels. */
  tallOf(index: number): number {
    const tall = halfOf(this.land, index) * 2 * this.scale;
    return this.#found?.has(index) ? Math.max(tall, this.leastFound * this.searching) : tall;
  }

  leave(): void {
    this.album.close();
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  draw(now: number): void {
    const [gl, { canvas }] = [this.#gl, this];
    const ratio = Math.min(devicePixelRatio, 2);
    const [width, height] = [Math.round(this.width * ratio), Math.round(this.height * ratio)];
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    this.#now = now;
    this.isAppearing = false;
    this.album.unpack(now);
    this.look();
    gl.viewport(0, 0, width, height);
    this.#drawSky(width, height, ratio);
    this.#begin();
    const tall = this.land.grid.height * this.scale * ratio;
    // From the sharpest to the plain colors, so that nothing is painted below something else.
    if (tall * 2 > FROM_OWN) this.#drawOwn(ratio);
    for (const level of [2, 1, 0]) if (this.landed >= 1 || level === 0) this.#drawSheets(level, tall);
    // While they come together, they come from everywhere.
    if (this.landed < 1) this.#paint({ tier: 0, from: 0, count: this.land.games.ids.length, pictured: 0, lift: 0 });
    if (this.heading) this.#askAhead(this.heading, ratio);
    this.album.tidy(this.#limits.pictures);
  }

  /** The sharp pictures of the place that somebody will see next. */
  #askAhead(heading: View, ratio: number): void {
    const here = this.view;
    this.view = heading;
    const tall = this.land.grid.height * this.scale * ratio;
    const level = tall >= FROM[2]! ? 2 : 1;
    if (tall >= FROM[level]!) for (const { sheet } of this.#seen(this.land.tiers[level]!.sheets).slice(0, this.#limits.sheets[level])) if (sheet.file) this.album.get(planetFile(sheet.file));
    this.view = here;
  }

  #drawSky(width: number, height: number, ratio: number): void {
    const gl = this.#gl;
    gl.disable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#who[0]!);
    gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_INT, 8, 0);
    gl.useProgram(this.#sky);
    gl.uniform3f(this.#air("planet"), this.aside * width, -this.down * height, this.edge * ratio);
    gl.uniform2f(this.#air("size"), width, height);
    gl.uniform3f(this.#air("tint"), ...TINT);
    gl.uniform1f(this.#air("landed"), Math.min(1, this.landed * 1.4));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  #begin(): void {
    const gl = this.#gl;
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.#covers);
    gl.uniformMatrix4fv(this.#cover("view"), false, this.matrix);
    gl.uniform3f(this.#cover("eye"), ...this.eye);
    gl.uniform1f(this.#cover("landed"), this.landed);
    gl.uniform2fv(this.#cover("risen"), this.risen);
    gl.uniform1f(this.#cover("dim"), this.dim);
    gl.uniform3f(this.#cover("tint"), ...TINT);
    gl.uniform1f(this.#cover("searching"), this.searching);
    gl.uniform1f(this.#cover("least"), this.leastFound / 2 / this.scale);
    for (const [unit, name] of ["places", "looks", "lights"].entries()) {
      gl.uniform1i(this.#cover(name), unit + 1);
      gl.activeTexture(gl.TEXTURE1 + unit);
      gl.bindTexture(gl.TEXTURE_2D, this.#tables[unit]!);
    }
    gl.uniform1i(this.#cover("picture"), 0);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** The sheets that can be seen, those in the middle first. */
  #seen(sheets: Sheet[]): { sheet: Sheet; number: number; away: number }[] {
    const eye = this.eye;
    const far = 1 + this.view.high;
    const horizon = Math.acos(1 / far);
    const [middleX, middleY] = [this.width * (0.5 + this.aside), this.height * (0.5 + this.down)];
    return sheets.flatMap((sheet, number) => {
      if (sheet.count === 0 || Math.acos(Math.min(1, dot(sheet.middle, eye) / far)) - sheet.reach > horizon) return [];
      const { x, y } = this.screen(sheet.middle);
      const wide = sheet.reach * this.scale;
      if (x < -wide || y < -wide || x > this.width + wide || y > this.height + wide) return [];
      return [{ sheet, number, away: Math.hypot(x - middleX, y - middleY) }];
    }).toSorted((a, b) => a.away - b.away);
  }

  #drawSheets(level: number, tall: number): void {
    const { sheets } = this.land.tiers[level]!;
    const found = this.#found ? this.#foundSheets[level] : undefined;
    const isNear = tall >= FROM[level]!;
    // The middle tier is sharp enough for what was found.
    if (!isNear && (level !== 1 || !found?.size)) return;
    let left = this.#limits.sheets[level]!;
    for (const { sheet, number } of this.#seen(sheets)) {
      if (left === 0) return;
      if (!(isNear || found?.has(number))) continue;
      const picture = sheet.file ? this.album.get(planetFile(sheet.file), level === 0 || !this.heading) : null;
      if (sheet.file) left -= 1;
      if (!picture) {
        // Until its picture is there, a cover is a plain color.
        if (level === 0) this.#paint({ tier: 0, from: sheet.from, count: sheet.count, pictured: 0, lift: 0 });
        continue;
      }
      const pictured = level === 0 ? Math.min(1, (this.#now - picture.since) / APPEARS) : 1;
      if (pictured < 1) this.isAppearing = true;
      this.#gl.bindTexture(this.#gl.TEXTURE_2D, picture.texture);
      this.#paint({ tier: level, from: sheet.from, count: sheet.count, pictured, lift: LIFT * (level + 1), sheet });
    }
  }

  /** The nearest covers, each with a picture of its own. */
  #drawOwn(ratio: number): void {
    const { sheets, who } = this.land.tiers[2]!;
    const near: { at: number; away: number; image: string }[] = [];
    for (const { sheet } of this.#seen(sheets)) {
      for (let at = sheet.from; at < sheet.from + sheet.count; at += 1) {
        const index = who[at * 2]!;
        const tall = halfOf(this.land, index) * 2 * this.scale;
        if (tall * ratio < FROM_OWN) continue;
        const { x, y } = this.screen(pointOf(this.land, index));
        const image = x > -tall && y > -tall && x < this.width + tall && y < this.height + tall ? this.imageOf(index) : null;
        if (image) near.push({ at, away: Math.hypot(x - this.width / 2, y - this.height / 2), image });
      }
    }
    for (const { at, image } of near.toSorted((a, b) => a.away - b.away).slice(0, this.#limits.own)) {
      const picture = this.album.get(image, !this.heading);
      if (!picture) continue;
      this.#gl.bindTexture(this.#gl.TEXTURE_2D, picture.texture);
      this.#paint({ tier: 2, from: at, count: 1, pictured: 1, lift: LIFT * 4 });
    }
  }

  #paint({ tier, from, count, pictured, lift, sheet }: { tier: number; from: number; count: number; pictured: number; lift: number; sheet?: Sheet }): void {
    const gl = this.#gl;
    gl.uniform1f(this.#cover("pictured"), pictured);
    gl.uniform1f(this.#cover("lift"), lift);
    gl.uniform2f(this.#cover("cover"), sheet ? TIERS[tier]!.width : 0, sheet ? TIERS[tier]!.height : 0);
    gl.uniform2f(this.#cover("sheet"), sheet?.width ?? 1, sheet?.height ?? 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#who[tier]!);
    gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_INT, 8, from * 8);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}
