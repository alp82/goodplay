import { planetFile } from "../../core/planet/address.ts";
import { TIERS } from "../../core/planet/grid.ts";
import { Album } from "./album.ts";
import { Camera, type View } from "./camera.ts";
import { Crowd } from "./crowd.ts";
import { Faces } from "./faces.ts";
import { dot, type Ground, type Sheet } from "./ground.ts";
import { COVER_COLORS, COVERS, program, SKY, SKY_COLORS, TABLE, uniformsOf } from "./shaders.ts";

/** A sheet of each tier is brought once a cover is so many real pixels high. */
const FROM = [0, 34, 92];
/** From here on a cover has a picture of its own. */
const FROM_OWN = 214;
/** Milliseconds between two looks at which found covers are in sight and need a sharper picture. */
const LOOK_AFTER = 180;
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
  /** Columns and rows of covers that were found, in a middle size and a large one. */
  faces: [middle: readonly [number, number], large: readonly [number, number]];
}
const LARGE: Limits = { sheets: [400, 60, 30], own: 60, pictures: 420, faces: [[68, 44], [24, 14]] };
/** A phone has less memory, and less room to fill. */
const SMALL: Limits = { sheets: [400, 26, 14], own: 20, pictures: 260, faces: [[34, 44], [15, 14]] };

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
  readonly crowd: Crowd;
  /** What was found, in a middle size and a large one. */
  readonly faces: readonly [middle: Faces, large: Faces];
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
  /** The numbers of all covers, for whoever is drawn alone. */
  readonly #each: WebGLBuffer;
  readonly #ready: WebGLBuffer;
  #now = 0;
  #lookedAt = 0;
  /** Not everything that is in sight gets a sharper picture. Otherwise the small ones aren't asked for. */
  #needsSmall = true;
  /** The sheets of the first tier that have something of what was found. */
  #foundOn: { found: readonly number[] | null; sheets: Set<Sheet> } = { found: null, sheets: new Set() };
  isAppearing = false;
  /** Some sheet that is in sight wasn't made yet when this map was. */
  lacks = false;
  hasDrawn = false;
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
    this.crowd = new Crowd(ground);
    const [middle, large] = this.#limits.faces;
    const map = ground.file.slice(ground.file.lastIndexOf("/") + 1);
    this.faces = [new Faces(gl, map, 1, middle), new Faces(gl, map, 2, large)];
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
    const list = (who: Uint32Array) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, who, gl.STATIC_DRAW);
      return buffer;
    };
    const { games } = ground;
    this.#who = ground.tiers.map(({ who }) => list(who));
    this.#each = list(Uint32Array.from({ length: games.ids.length * 2 }, (_, at) => (at % 2 === 0 ? at / 2 : 0)));
    this.#ready = gl.createBuffer();
    const looks = new Uint8Array(games.ids.length * 4);
    for (let index = 0; index < games.ids.length; index += 1) looks.set([...games.colors.subarray(index * 3, index * 3 + 3), games.peaks[index]!], index * 4);
    this.#tables = [this.#table(this.crowd.places), this.#table(looks), this.#table(this.crowd.states)];
  }

  /** A list that the shaders can read, four numbers for each game. */
  #table(values: Float32Array | Uint8Array): WebGLTexture {
    const gl = this.#gl;
    const into = gl.createTexture();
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

  /** Tells the graphics card where everybody is now. */
  #tell(): void {
    if (!this.crowd.isNew) return;
    this.crowd.isNew = false;
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0);
    for (const [table, values] of [[0, this.crowd.places], [2, this.crowd.states]] as const) {
      const rows = Math.floor(values.length / 4 / TABLE);
      const left = values.length / 4 - rows * TABLE;
      gl.bindTexture(gl.TEXTURE_2D, this.#tables[table]!);
      if (rows > 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TABLE, rows, gl.RGBA, gl.FLOAT, values);
      if (left > 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, rows, left, 1, gl.RGBA, gl.FLOAT, values, rows * TABLE * 4);
    }
  }

  /** How high a cover is on the screen, in pixels. */
  tallOf(index: number): number {
    return this.crowd.halfOf(index) * 2 * this.scaleAt(this.crowd.outOf(index));
  }

  /** Where the middle of a cover is on the screen. */
  spotOf(index: number): { x: number; y: number; facing: number } {
    return this.spot(this.crowd.pointOf(index), this.crowd.outOf(index));
  }

  #isInside({ x, y }: { x: number; y: number }, around: number): boolean {
    return x > -around && y > -around && x < this.width + around && y < this.height + around;
  }

  /** Whether pictures of what is in sight are still on their way. */
  get isBusy(): boolean {
    return this.isAppearing || this.album.isBusy || this.faces.some(({ isBusy }) => isBusy);
  }

  leave(): void {
    this.album.close();
    for (const faces of this.faces) faces.close();
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  draw(now: number): void {
    // The browser has taken the graphics card away.
    if (this.#gl.isContextLost()) return;
    const [gl, { canvas }] = [this.#gl, this];
    const ratio = Math.min(devicePixelRatio, 2);
    const [width, height] = [Math.round(this.width * ratio), Math.round(this.height * ratio)];
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    this.#now = now;
    this.isAppearing = this.lacks = false;
    this.album.unpack(now);
    for (const faces of this.faces) faces.unpack(now);
    this.radius = this.crowd.radius;
    this.#tell();
    this.look();
    gl.viewport(0, 0, width, height);
    this.#drawSky(width, height, ratio);
    this.#begin();
    const tall = this.land.grid.height * this.scale * ratio;
    // From the sharpest to the plain colors, so that nothing is painted below something else.
    if (this.landed >= 1) this.#drawOwn(ratio, tall);
    if (this.crowd.isHome) for (const level of [2, 1, 0]) if (this.landed >= 1 || level === 0) this.#drawSheets(level, tall);
    if (!this.crowd.isHome) {
      this.#askFaces(ratio);
      for (const level of [1, 0] as const) this.#drawFaces(this.faces[level], LIFT * (level + 2));
      this.#drawAll();
    }
    // While they come together, they come from everywhere.
    if (this.landed < 1) this.#paint({ tier: 0, from: 0, count: this.land.games.ids.length, pictured: 0, lift: 0 });
    if (this.heading && this.crowd.isHome) this.#askAhead(this.heading, ratio);
    this.album.tidy(this.#limits.pictures);
    this.hasDrawn = true;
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
    gl.uniform1f(this.#cover("ground"), Math.max(0, (this.radius - 0.8) * 5));
    for (const [unit, name] of ["places", "looks", "states"].entries()) {
      gl.uniform1i(this.#cover(name), unit + 1);
      gl.activeTexture(gl.TEXTURE1 + unit);
      gl.bindTexture(gl.TEXTURE_2D, this.#tables[unit]!);
    }
    gl.uniform1i(this.#cover("picture"), 0);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** The sheets that can be seen, those in the middle first. */
  #seen(sheets: Sheet[]): { sheet: Sheet; away: number }[] {
    const eye = this.eye;
    const far = 1 + this.view.high;
    const horizon = Math.acos(1 / far);
    const [middleX, middleY] = [this.width * (0.5 + this.aside), this.height * (0.5 + this.down)];
    return sheets.flatMap((sheet) => {
      if (sheet.count === 0 || Math.acos(Math.min(1, dot(sheet.middle, eye) / far)) - sheet.reach > horizon) return [];
      const { x, y } = this.screen(sheet.middle);
      const wide = sheet.reach * this.scale;
      if (x < -wide || y < -wide || x > this.width + wide || y > this.height + wide) return [];
      return [{ sheet, away: Math.hypot(x - middleX, y - middleY) }];
    }).toSorted((a, b) => a.away - b.away);
  }

  #drawSheets(level: number, tall: number): void {
    const { sheets } = this.land.tiers[level]!;
    if (tall < FROM[level]!) return;
    let left = this.#limits.sheets[level]!;
    for (const { sheet } of this.#seen(sheets)) {
      if (left === 0) return;
      const picture = sheet.file ? this.album.get(planetFile(sheet.file), level === 0 || !this.heading) : null;
      if (sheet.file) left -= 1;
      else this.lacks = true;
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

  /** Everybody with a small picture, wherever they are. While neighbours fly apart, no sheet has a place of its own. */
  #drawAll(): void {
    const { crowd } = this;
    const [{ sheets, who }, { found }] = [this.land.tiers[0]!, crowd];
    if (this.#foundOn.found !== found) {
      const own = new Set(found);
      this.#foundOn = { found, sheets: new Set(sheets.filter(({ from, count }) => who.subarray(from * 2, (from + count) * 2).some((index, at) => at % 2 === 0 && own.has(index)))) };
    }
    for (const sheet of sheets) {
      if (sheet.count === 0 || (crowd.isStill && !this.#foundOn.sheets.has(sheet))) continue;
      const picture = sheet.file ? this.album.get(planetFile(sheet.file), this.#needsSmall) : null;
      if (!sheet.file) this.lacks = true;
      if (picture) this.#gl.bindTexture(this.#gl.TEXTURE_2D, picture.texture);
      this.#paint({ tier: 0, from: sheet.from, count: sheet.count, pictured: picture ? 1 : 0, lift: LIFT, ...(picture && { sheet }) });
    }
  }

  /** Asks for sharper pictures of what was found: of what one sees first, and then of the rest, as far as there is room. */
  #askFaces(ratio: number): void {
    const { crowd, faces: [middle, large] } = this;
    if (!crowd.found?.length) return void (this.#needsSmall = true);
    // The last look counts, also when nothing moves any more.
    if (this.#now - this.#lookedAt < LOOK_AFTER) return void (this.isAppearing = true);
    this.#lookedAt = this.#now;
    const { half, out } = crowd.goalOf(crowd.found[0]!);
    const tall = half * 2 * this.scaleAt(out) * ratio;
    const isSmall = tall < TIERS[0]!.height * 1.3;
    this.#needsSmall = isSmall || crowd.found.length > middle.room || middle.lacks || large.lacks;
    if (isSmall) return;
    const seen = new Set(crowd.found.filter((index) => {
      const { point, out: far } = crowd.goalOf(index);
      const at = this.spot(point, far);
      return at.facing > 0.05 && this.#isInside(at, tall);
    }));
    const wanted = [...seen, ...crowd.found.slice(0, middle.room).filter((index) => !seen.has(index))];
    if (tall > TIERS[1]!.height && (seen.size <= large.room || crowd.found.length <= large.room)) large.want(wanted);
    else middle.want(wanted);
  }

  #drawFaces({ ready, size, texture }: Faces, lift: number): void {
    const gl = this.#gl;
    if (ready.length === 0 || this.landed < 1) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#ready);
    gl.bufferData(gl.ARRAY_BUFFER, ready, gl.DYNAMIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    this.#instances({ from: 0, count: ready.length / 2, pictured: 1, lift, cover: size.cover, sheet: [size.width, size.height] });
  }

  /** The nearest covers, each with a picture of its own. */
  #drawOwn(ratio: number, usual: number): void {
    const { crowd } = this;
    const near: { index: number; away: number; image: string }[] = [];
    const look = (index: number) => {
      const tall = this.tallOf(index);
      if (tall * ratio < FROM_OWN) return;
      const at = this.spotOf(index);
      const image = at.facing > 0.05 && this.#isInside(at, tall) ? this.imageOf(index) : null;
      if (image) near.push({ index, away: Math.hypot(at.x - this.width / 2, at.y - this.height / 2), image });
    };
    if (crowd.found?.length) crowd.found.forEach(look);
    else if (crowd.isHome && usual * 2 > FROM_OWN) {
      const { sheets, who } = this.land.tiers[2]!;
      for (const { sheet } of this.#seen(sheets)) for (let at = sheet.from; at < sheet.from + sheet.count; at += 1) look(who[at * 2]!);
    }
    const gl = this.#gl;
    for (const { index, image } of near.toSorted((a, b) => a.away - b.away).slice(0, this.#limits.own)) {
      const picture = this.album.get(image, !this.heading);
      if (!picture) continue;
      gl.bindTexture(gl.TEXTURE_2D, picture.texture);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#each);
      this.#instances({ from: index, count: 1, pictured: 1, lift: LIFT * 4 });
    }
  }

  #paint({ tier, sheet, ...rest }: { tier: number; from: number; count: number; pictured: number; lift: number; sheet?: Sheet }): void {
    this.#gl.bindBuffer(this.#gl.ARRAY_BUFFER, this.#who[tier]!);
    const { width, height } = TIERS[tier]!;
    this.#instances(sheet ? { ...rest, cover: [width, height], sheet: [sheet.width, sheet.height] } : rest);
  }

  #instances({ from, count, pictured, lift, cover = [0, 0], sheet = [1, 1] }: { from: number; count: number; pictured: number; lift: number; cover?: readonly [number, number]; sheet?: readonly [number, number] }): void {
    const gl = this.#gl;
    gl.uniform1f(this.#cover("pictured"), pictured);
    gl.uniform1f(this.#cover("lift"), lift);
    gl.uniform2f(this.#cover("cover"), ...cover);
    gl.uniform2f(this.#cover("sheet"), ...sheet);
    gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_INT, 8, from * 8);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}
