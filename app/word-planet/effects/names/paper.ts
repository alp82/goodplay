import type { Color } from "../../paint/looks.ts";
import type { Shape } from "./shape.ts";

/** What the effects of a name are drawn on: one point for each of their pixels. The letters themselves are not on it. They lie on top, as smooth as they are, so nothing here can cover one. */
export class Paper {
  readonly shape: Shape;
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  /** The two colors of its area. */
  readonly a: Color;
  readonly b: Color;

  constructor(shape: Shape, [a, b]: readonly [Color, Color]) {
    [this.shape, this.w, this.h, this.a, this.b] = [shape, shape.w, shape.h, a, b];
    this.data = new Uint8Array(shape.w * shape.h * 4);
  }

  clear(): void {
    this.data.fill(0);
  }
  /** One pixel over what is there. `light` makes it whiter, and with less than 0 darker. */
  px(x: number, y: number, color: Color, alpha: number, light = 0): void {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return;
    this.at(j * this.w + i, color, alpha, light);
  }
  at(k: number, color: Color, alpha: number, light = 0): void {
    // Under a letter there is nothing: it may be dimmed, and then one would see through it.
    if (alpha <= 0.01 || this.shape.far[k]! < -0.45) return;
    const a = Math.min(1, alpha);
    const [d, o] = [this.data, k * 4];
    for (const q of [0, 1, 2] as const) {
      const own = light >= 0 ? color[q] + (1 - color[q]) * light : color[q] * (1 + light);
      d[o + q] = own * a * 255 + d[o + q]! * (1 - a);
    }
    d[o + 3] = a * 255 + d[o + 3]! * (1 - a);
  }
  /** A small drawing, a letter for each pixel: `a` is the area's first color and `w` white. Its lower middle stands at that place. */
  stamp(rows: readonly string[], { x, y }: { x: number; y: number }, alpha: number): void {
    const [x0, y0] = [Math.round(x - rows[0]!.length / 2), Math.round(y) - rows.length];
    for (const [j, row] of rows.entries()) {
      for (const [i, sign] of [...row].entries()) if (sign !== ".") this.px(x0 + i, y0 + j, this.a, alpha, sign === "w" ? 0.85 : 0);
    }
  }
}
