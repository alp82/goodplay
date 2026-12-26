import { COVERS_AT_ONCE, PLANET } from "../../../core/planet/address.ts";
import { MIDDLE, SIDE, SMALL } from "./sheets.ts";
import { Shelf } from "./shelf.ts";
import type { Asked, Came } from "./unpack.worker.ts";

/** What the painter has to know of each game, by its number on this planet. */
export interface Games {
  /** Its number on the map of all games, whose server hands out small covers by it, or null when it has none there. */
  places: (number | null)[];
  /** The color of its cover, three numbers from 0 to 255 each. */
  colors: number[];
  /** What its large cover is called, as soon as somebody has asked for its name. */
  images: (string | undefined)[];
}

/** So many milliseconds of each picture may go into bringing over covers, and so many if the last one was late. One always comes. */
const [BRING, LATE] = [2.5, 0.5];
/** A cover comes in over this long. */
const FADE = 200;
/** So many requests for small covers go out together, so many of them for covers that nobody sees yet, and so many for large ones. */
const [SMALL_ONES, AHEAD_ONES, LARGE_ONES] = [4, 2, 14];
/** Milliseconds that a large one has to be in sight before it is worth asking for, and so many for the largest. */
const [STAYS, STAYS_LONG] = [45, 260];
/** As many points of the screen as each size has across: whoever sees more of it needs the next one. */
const NEXT = { small: 66, middle: 150, sharp: 300 };

interface Way {
  shelf: Shelf;
  game: number;
}

/** The covers on the graphics card, in four sizes, and the way there. What is seen says what it needs, the nearest first. */
export class Covers {
  readonly #gl: WebGL2RenderingContext;
  readonly #games: Games;
  readonly #empty: WebGLTexture;
  readonly #map: string;
  readonly small: Shelf;
  readonly middle: Shelf;
  readonly sharp: Shelf;
  readonly large: Shelf;
  readonly #workers: Worker[];
  readonly #way = new Map<number, Way>();
  #key = 0;
  #next = 0;
  #batches = { small: 0, large: 0, ahead: 0 };
  readonly #left = new Map<number, { left: number; isAhead: boolean }>();
  readonly #wanted = new Map<number, number>();
  readonly #seen = new Map<number, number>();
  readonly #came: Came[] = [];
  #frame = 0;
  #now = 0;
  /** Those that somebody may see soon, the likeliest first. They come in their smallest size as soon as nothing that is in sight is on its way. */
  ahead: number[] = [];
  /** Called when one has arrived, because somebody has to draw it. */
  onCome: () => void = () => {};
  /** Called when the server numbers the games in another way by now. */
  onOther: () => void = () => {};

  constructor(gl: WebGL2RenderingContext, { map, games, workers }: { map: string; games: Games; workers: Worker[] }) {
    [this.#gl, this.#map, this.#games, this.#workers] = [gl, map, games, workers];
    const isSmall = Math.min(innerWidth, innerHeight) < 600;
    const sheets = (own: typeof SMALL, many: number) => new Shelf(this.#array(SIDE, SIDE, many, 3), { ...own, many: many * own.each });
    const single = (wide: number, tall: number, many: number) => new Shelf(this.#empty, { wide, tall, many });
    this.small = sheets(SMALL, isSmall ? 2 : 4);
    this.middle = sheets(MIDDLE, isSmall ? 3 : 6);
    // Both samplers need a complete array even when no large cover has been requested.
    this.#empty = this.#array(1, 1, 1, 1);
    this.sharp = single(264, 352, isSmall ? 90 : 240);
    this.large = single(528, 704, isSmall ? 10 : 40);
    for (const worker of this.#workers) worker.onmessage = ({ data }: MessageEvent<Came>) => this.#hears(data);
  }

  /** Small covers have 16 bits for each point, large ones 32, and each its smaller versions. */
  #array(wide: number, tall: number, many: number, levels: 1 | 2 | 3): WebGLTexture {
    const gl = this.#gl;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, levels === 3 ? gl.RGB565 : gl.RGBA8, wide, tall, many);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  begin(now: number): void {
    this.#frame += 1;
    this.#now = now;
    this.#wanted.clear();
  }

  /** `sees` is how many points of the screen it is wide. */
  want(game: number, sees: number): void {
    if (sees > (this.#wanted.get(game) ?? 0)) this.#wanted.set(game, sees);
  }

  /** Where the pictures of a cover are, how far each has come in, and its color, as twelve numbers, the last of them `more`. */
  describe(game: number, sees: number, more: number, d: Float32Array, o: number): void {
    const { colors } = this.#games;
    this.#look(this.small, game, d, o);
    this.#look(this.middle, game, d, o + 1);
    if (sees > NEXT.small) this.#look(this.sharp, game, d, o + 2);
    else d[o + 2] = d[o + 6] = 0;
    if (sees > NEXT.sharp) this.#look(this.large, game, d, o + 3);
    else d[o + 3] = d[o + 7] = 0;
    for (const k of [0, 1, 2]) d[o + 8 + k] = colors[game * 3 + k]! / 255;
    d[o + 11] = more;
  }

  #look(shelf: Shelf, game: number, d: Float32Array, o: number): void {
    const kept = shelf.kept.get(game);
    if (kept) kept.usedAt = this.#frame;
    [d[o], d[o + 4]] = kept?.since ? [kept.room, Math.min(1, (this.#now - kept.since) / FADE)] : [0, 0];
  }

  /** At the end of each picture: what has come goes over to the graphics card, a little each time, and what is missing is asked for. */
  end(isLate: boolean): void {
    this.#bring(isLate);
    for (const game of this.#seen.keys()) if (!this.#wanted.has(game)) this.#seen.delete(game);
    for (const game of this.#wanted.keys()) if (!this.#seen.has(game)) this.#seen.set(game, this.#now);
    this.#askSmall();
    this.#askLarge();
  }
  /** Whether something is still on its way to the screen. */
  get isWaiting(): boolean {
    return this.#came.length > 0;
  }

  /** Whether some that somebody sees are still to come. */
  get isBusy(): boolean {
    return this.#way.size > 0;
  }

  #lacks(shelf: Shelf, game: number): boolean {
    return !shelf.kept.has(game) && !shelf.none.has(game);
  }

  /** Whether somebody has seen it for longer than that by now. */
  #staysFor(game: number, time: number): boolean {
    return this.#now - (this.#seen.get(game) ?? this.#now) > time;
  }

  #askSmall(): void {
    if (this.#batches.small >= SMALL_ONES) return;
    for (const [shelf, { tier }, from, to] of [[this.small, SMALL, 0, NEXT.small * 1.3], [this.middle, MIDDLE, NEXT.small, Infinity]] as const) {
      const games = [...this.#wanted].filter(([game, sees]) => sees > from && sees <= to && this.#games.places[game] !== null && this.#lacks(shelf, game)).toSorted((a, b) => b[1] - a[1]).slice(0, COVERS_AT_ONCE);
      this.#askSheet(shelf, tier, games.map(([game]) => game));
      if (this.#batches.small >= SMALL_ONES) return;
    }
    const { small, large, ahead } = this.#batches;
    if (small > ahead || large > 0 || ahead >= AHEAD_ONES) return;
    const soon = this.ahead.filter((game) => this.#games.places[game] !== null && this.#lacks(this.small, game));
    this.#askSheet(this.small, SMALL.tier, soon.slice(0, COVERS_AT_ONCE), true);
  }
  #askSheet(shelf: Shelf, tier: 1 | 2, games: number[], isAhead = false): void {
    const taken = games.filter((game) => shelf.take(game, this.#frame));
    if (taken.length === 0) return;
    const keys = taken.map((game) => this.#send(shelf, game));
    const batch = { left: keys.length, isAhead };
    for (const key of keys) this.#left.set(key, batch);
    this.#batches.small += 1;
    if (isAhead) this.#batches.ahead += 1;
    this.#ask({ kind: "small", keys, address: `${PLANET}/covers`, body: JSON.stringify({ map: this.#map, tier, who: taken.map((game) => this.#games.places[game]) }), wide: shelf.wide, tall: shelf.tall });
  }

  /** The largest ones first, and only what stays in sight for more than a blink. */
  #askLarge(): void {
    if (this.#batches.large >= LARGE_ONES || this.#came.length > 12) return;
    const games = [...this.#wanted].filter(([game, sees]) => sees > NEXT.middle && this.#games.images[game] !== undefined && this.#staysFor(game, STAYS)).toSorted((a, b) => b[1] - a[1]);
    for (const [game, sees] of games) {
      if (this.#batches.large >= LARGE_ONES) return;
      if (this.#lacks(this.sharp, game)) this.#askOne(this.sharp, game, "cover_big");
      else if (sees > NEXT.sharp && this.#staysFor(game, STAYS_LONG) && this.#lacks(this.large, game)) this.#askOne(this.large, game, "cover_big_2x");
    }
  }

  #askOne(shelf: Shelf, game: number, size: string): void {
    if (!shelf.take(game, this.#frame)) return;
    if (shelf.texture === this.#empty) shelf.texture = this.#array(shelf.wide, shelf.tall, shelf.many, 2);
    this.#batches.large += 1;
    this.#ask({ kind: "large", key: this.#send(shelf, game), address: `/pictures/${size}/${this.#games.images[game]}.jpg`, wide: shelf.wide, tall: shelf.tall });
  }

  #send(shelf: Shelf, game: number): number {
    this.#way.set((this.#key += 1), { shelf, game });
    return this.#key;
  }

  #ask(asked: Asked): void {
    this.#next = (this.#next + 1) % this.#workers.length;
    this.#workers[this.#next]!.postMessage(asked);
  }

  #hears(came: Came): void {
    const batch = this.#left.get(came.key);
    if (!batch) this.#batches.large -= 1;
    else if ((batch.left -= 1) === 0) {
      this.#batches.small -= 1;
      if (batch.isAhead) this.#batches.ahead -= 1;
    }
    this.#left.delete(came.key);
    this.#came.push(came);
    this.onCome();
    if (came.isOther) this.onOther();
  }

  #bring(isLate: boolean): void {
    const until = performance.now() + (isLate ? LATE : BRING);
    do {
      const cover = this.#came.shift();
      if (!cover) return;
      this.#put(cover);
    } while (performance.now() < until);
  }

  #put({ key, levels }: Came): void {
    const way = this.#way.get(key);
    if (!way) return;
    const { shelf, game } = way;
    this.#way.delete(key);
    if (!levels) return shelf.give(game);
    const kept = shelf.kept.get(game);
    if (!kept) return;
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, shelf.texture);
    const sheet = shelf === this.small ? SMALL : shelf === this.middle ? MIDDLE : null;
    if (sheet) gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2);
    const within = sheet ? kept.room % sheet.each : 0;
    const [x, y, layer] = sheet ? [(within % sheet.cols) * sheet.wide, Math.floor(within / sheet.cols) * sheet.tall, Math.floor(kept.room / sheet.each)] : [0, 0, kept.room];
    const [format, type] = sheet ? [gl.RGB, gl.UNSIGNED_SHORT_5_6_5] : [gl.RGBA, gl.UNSIGNED_BYTE];
    for (const [level, bytes] of levels.entries()) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, x >> level, y >> level, layer, shelf.wide >> level, shelf.tall >> level, 1, format, type, bytes);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    kept.since = this.#now;
  }

  leave(): void {
    for (const worker of this.#workers) worker.terminate();
  }
}
