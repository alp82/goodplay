import { crc32, deflateSync } from "node:zlib";

/** Pictures of the same size on one sheet, row after row, as a PNG. */
export function pngOf(frames, { w, h, cols }) {
  const [wide, high] = [cols * w, Math.ceil(frames.length / cols) * h];
  // Every line begins with a 0, which says that it is written as it is.
  const raw = Buffer.alloc(high * (wide * 4 + 1));
  for (const [k, frame] of frames.entries()) for (let y = 0; y < h; y += 1) {
    const line = Math.floor(k / cols) * h + y;
    raw.set(frame.subarray(y * w * 4, (y + 1) * w * 4), line * (wide * 4 + 1) + 1 + (k % cols) * w * 4);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(wide, 0);
  head.writeUInt32BE(high, 4);
  // Eight bits for each of four colors, of which the last one is how much is there.
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
function chunk(type, body) {
  const all = Buffer.concat([Buffer.from(type), body]);
  const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(all));
  return Buffer.concat([size, all, sum]);
}
