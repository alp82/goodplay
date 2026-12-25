import type { Ink, Letters } from "./letters.ts";

/** The letters, their running sums, and the table of where each stands. */
export type Inks = [letters: WebGLTexture, sums: WebGLTexture, table: WebGLTexture];

const ROW = 1024;

export function inksOf(gl: WebGL2RenderingContext, letters: Letters, { points, sums: running }: Ink): Inks {
  const { wide, tall } = letters.file;
  const make = (filter: number, min = filter) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  };
  const own = make(gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RG8, wide, tall);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wide, tall, gl.RG, gl.UNSIGNED_BYTE, points);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  const sums = make(gl.LINEAR);
  const [w, h] = [wide >> 1, tall >> 1];
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, w, h);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.FLOAT, running);
  const table = make(gl.NEAREST);
  const rows = Math.ceil((letters.many * 2) / ROW);
  const places = new Float32Array(ROW * rows * 4);
  places.set(letters.table);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW, rows);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, rows, gl.RGBA, gl.FLOAT, places);
  return [own, sums, table];
}
