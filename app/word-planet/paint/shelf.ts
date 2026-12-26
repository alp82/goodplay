interface Kept {
  room: number;
  usedAt: number;
  /** When its picture came, or 0. */
  since: number;
}

/** Room for so many covers of one size. When all of it is taken, the one that nobody has seen for the longest goes. */
export class Shelf {
  readonly kept = new Map<number, Kept>();
  /** Those whose picture didn't come. */
  readonly none = new Set<number>();
  texture: WebGLTexture;
  readonly many: number;
  readonly wide: number;
  readonly tall: number;
  readonly #free: number[];

  constructor(texture: WebGLTexture, { wide, tall, many }: { wide: number; tall: number; many: number }) {
    [this.texture, this.wide, this.tall] = [texture, wide, tall];
    this.many = many;
    this.#free = Array.from({ length: many }, (_, k) => many - 1 - k);
  }

  /** Takes room for a cover, or gives false while everything here is in sight. */
  take(game: number, frame: number): boolean {
    const room = this.#free.pop() ?? this.#oldest(frame);
    if (room === null) return false;
    this.kept.set(game, { room, usedAt: frame, since: 0 });
    return true;
  }

  #oldest(frame: number): number | null {
    let [usedLast, oldest] = [frame - 20, -1];
    for (const [game, { usedAt, since }] of this.kept) if (since > 0 && usedAt < usedLast) [usedLast, oldest] = [usedAt, game];
    const room = this.kept.get(oldest)?.room ?? null;
    this.kept.delete(oldest);
    return room;
  }

  /** Its picture doesn't come. */
  give(game: number): void {
    this.none.add(game);
    const kept = this.kept.get(game);
    if (!kept) return;
    this.kept.delete(game);
    this.#free.push(kept.room);
  }
}
