import type { Glass, Pass } from "../glass.ts";
import type { Color } from "../looks.ts";
import { makeProgram, type Program } from "../programs.ts";
import { EYE_F, EYE_V } from "./shaders.ts";

export interface EyeLook {
  x: number;
  y: number;
  size: number;
  turn?: number;
  color: Color;
  alpha: number;
  /** 0 closed with its lashes, 1 open. */
  open: number;
  /** Where it looks, from -1 to 1 across and down. */
  gaze: readonly [x: number, y: number];
}
/** Eyes that open and close. */
export class Eyes {
  readonly #glass: Glass;
  #program: Program | null = null;
  #plain: WebGLVertexArrayObject | null = null;
  constructor(glass: Glass) {
    this.#glass = glass;
  }
  put(look: EyeLook): void {
    if (look.alpha < 0.01) return;
    this.#glass.add({ draw: (gl, view) => this.#draw(gl, view, look) });
  }
  #draw(gl: WebGL2RenderingContext, { wide, tall, ratio }: Parameters<Pass["draw"]>[1], { x, y, size, turn = 0, color, alpha, open, gaze }: EyeLook): void {
    const { own, at } = (this.#program ??= makeProgram(gl, EYE_V, EYE_F));
    if (!this.#plain) {
      this.#plain = gl.createVertexArray();
      gl.bindVertexArray(this.#plain);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
    gl.useProgram(own);
    gl.bindVertexArray(this.#plain);
    gl.uniform2f(at("size"), wide, tall);
    gl.uniform1f(at("ratio"), ratio);
    gl.uniform4f(at("spot"), x, y, size, turn);
    gl.uniform4f(at("how"), open, ...gaze, 1);
    gl.uniform4f(at("paint"), ...color, alpha);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
