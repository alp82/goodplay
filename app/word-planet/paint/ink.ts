import type { Letters } from "./letters.ts";

/** The letters, their running sums along each line, of which two reads give any blur, and the table of where each stands. */
export type Ink = [letters: WebGLTexture, sums: WebGLTexture, table: WebGLTexture];

const ROW = 1024;

export function inkOf(gl: WebGL2RenderingContext, letters: Letters, ink: Uint8Array): Ink {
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
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wide, tall, gl.RG, gl.UNSIGNED_BYTE, ink);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  const sums = make(gl.LINEAR);
  const [w, h] = [wide >> 1, tall >> 1];
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, w, h);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.FLOAT, sumsOf(letters, ink));
  const table = make(gl.NEAREST);
  const rows = Math.ceil((letters.many * 2) / ROW);
  const places = new Float32Array(ROW * rows * 4);
  places.set(letters.table);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW, rows);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, rows, gl.RGBA, gl.FLOAT, places);
  return [own, sums, table];
}

/** For each letter, at half its size, how much of its line is covered from its beginning on. */
function sumsOf({ file: { wide, tall, em, pad, up, down }, table, many }: Letters, ink: Uint8Array): Float32Array {
  const [w, h] = [wide >> 1, tall >> 1];
  const sums = new Float32Array(w * h);
  for (let k = 0; k < many * 2; k += 1) {
    const [x, y, advance] = [table[k * 4]!, table[k * 4 + 1]!, table[k * 4 + 2]!];
    const half = (advance / 2 + pad) * em;
    const [from, to] = [Math.max(0, Math.floor((x - half) / 2)), Math.min(w, Math.ceil((x + half) / 2))];
    const [top, bottom] = [Math.max(0, Math.floor((y - (up + pad) * em) / 2)), Math.min(h, Math.floor((y + (down + pad) * em) / 2))];
    for (let j = top; j < bottom; j += 1) {
      let sum = 0;
      for (let i = from; i < to; i += 1) {
        const o = (j * 2 * wide + i * 2) * 2;
        const away = ((ink[o]! + ink[o + 2]! + ink[o + wide * 2]! + ink[o + wide * 2 + 2]!) / 1020 - 0.5) * 0.16;
        const on = Math.min(1, Math.max(0, away * (em / 2) + 0.5)) / (em / 2);
        sums[j * w + i] = sum + on / 2;
        sum += on;
      }
    }
  }
  return sums;
}
