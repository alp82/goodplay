import { ringed, PLACES } from "./rings.ts";
import { Canvas } from "./paint.ts";
import type { Subject } from "./subject.ts";
import { hang, mix, NIGHT, type Rgb, smooth } from "./work.ts";
import { AIR, cut, layLeft, leftOf } from "./side.ts";


export async function depth(subject: Subject): Promise<Buffer> {
  const canvas = new Canvas();
  const all = subject.around;
  const left = await leftOf(subject, PLACES.map(({ start }) => start - AIR - 46));
  const seats = ringed(PLACES[left.room]!);
  const arts = await Promise.all(seats.map(({ w, h }, at) => (all[at] ? cut(all[at], w, h) : null)));
  canvas.fill((x) => { const l = mix(0.5, 0.95, smooth(300, 1200, x)); return [NIGHT[0] * l, NIGHT[1] * l, NIGHT[2] * l] as Rgb; });
  const isOwn = subject.kind === "all" || all.slice(0, 5).every((one) => one.isOwn);
  // What is far away dissolves. The row alone stays clear.
  const haze = (x: number) => 0.52 * (1 - 0.8 * smooth(560, 1200, x));
  for (const [at, { x, y, w, turn, off }] of seats.entries()) {
    const art = arts[at];
    if (art) hang(canvas, art, { x, y, turn }, { alpha: off === 0 && isOwn ? 1 : haze, round: 3 + w * 0.035, hair: 0.06 });
  }
  await layLeft(canvas, left);
  return canvas.jpeg(82);
}
