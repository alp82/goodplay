import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { lay } from "./lay.mjs";

/** What a sign can do: it comes, stays, goes, and rushes past when the wheel is quick. */
const PARTS = ["come", "stay", "go", "fast"];

const load = (desk, path) => import(pathToFileURL(join(desk, path)));

/**
 * All pictures of one sign, cut to what is drawn.
 * A sign says its `area`, the `groups` that it stands for, how many seconds each part takes in `long` (`fast` in pictures), may `shift` everything a little on its sheet, and draws each part from `{ p, g, t, u, k, n }`.
 */
export async function framesOf(desk, name) {
  const { createFrame, painterFor } = await load(desk, "src/core/index.js");
  const { WIDE, HIGH, OX, OY, FPS } = await load(desk, "src/fx/signs/_lib.js");
  const { sign } = await load(desk, `src/fx/signs/${name}.js`);
  const [dx, dy] = sign.shift ?? [0, 0];
  const all = [];
  const parts = {};
  for (const part of PARTS) {
    const n = part === "fast" ? sign.long.fast : Math.round(sign.long[part] * FPS);
    parts[part] = [all.length, all.length + n - 1];
    for (let k = 0; k < n; k += 1) {
      const [front, back] = [createFrame(WIDE, HIGH), createFrame(WIDE, HIGH)];
      const [p, g] = [front, back].map((frame) => painterFor(frame).place(OX + dx, OY + dy));
      sign[part]({ p, g, t: k / FPS, u: along(part, k, n), k, n });
      all.push(lay({ front: front.color, back: back.color, light: back.light0, isTail: back.isTail }, WIDE, HIGH));
    }
  }
  const { kept, order } = onTwos(all, parts.stay);
  const box = boxOf(all, WIDE, HIGH);
  return {
    frames: kept.map((frame) => cut(frame, WIDE, box)), order, parts, fps: FPS, area: sign.area, groups: sign.groups,
    w: box.x1 - box.x0, h: box.y1 - box.y0, x: OX - box.x0, y: OY - box.y0, touches: all.some((frame) => touches(frame, WIDE, HIGH)),
  };
}

/** What comes is there in its last picture. What goes is gone one step after it, and what stays begins anew there. */
const along = (part, k, n) => (part === "come" ? (k + 1) / n : part === "go" ? (k + 1) / (n + 1) : k / n);

/** How many places differ between two pictures. */
function change(one, other) {
  let sum = 0;
  for (let k = 0; k < one.length; k += 4) {
    const isDrawn = one[k + 3] === 255;
    if (isDrawn ? one[k] !== other[k] || one[k + 1] !== other[k + 1] || one[k + 2] !== other[k + 2] : other[k + 3] === 255) sum += 1;
  }
  return sum;
}

/**
 * What stays is drawn on twos, as by hand. Only where much happens at once the picture between is drawn too.
 * `order` says for each step which picture it shows, so that none is kept twice.
 */
function onTwos(all, [first, last]) {
  const many = last - first + 1;
  const between = Array.from({ length: Math.floor(many / 2) }, (_, k) => first + k * 2 + 1)
    .map((at) => [at, change(all[at], all[at - 1]) + change(all[at], all[first + ((at + 1 - first) % many)])])
    .toSorted((a, b) => b[1] - a[1]);
  const usual = between[Math.floor(between.length / 2)][1];
  const busy = new Set(between.slice(0, 6).filter(([, sum]) => sum > usual * 1.5).map(([at]) => at));
  const [kept, seen, order] = [[], new Map(), []];
  for (const [at, frame] of all.entries()) {
    if (at >= first && at <= last && (at - first) % 2 === 1 && !busy.has(at)) {
      order.push(order[at - 1]);
      continue;
    }
    const key = Buffer.from(frame.buffer).toString("latin1");
    if (!seen.has(key)) seen.set(key, kept.push(frame) - 1);
    order.push(seen.get(key));
  }
  return { kept, order };
}

/** The box that holds whatever is drawn in any of them. */
function boxOf(all, wide, high) {
  const box = { x0: wide, y0: high, x1: 0, y1: 0 };
  for (const frame of all) for (let k = 0; k < wide * high; k += 1) {
    if (frame[k * 4 + 3] <= 6) continue;
    const [x, y] = [k % wide, Math.floor(k / wide)];
    Object.assign(box, { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x + 1), y1: Math.max(box.y1, y + 1) });
  }
  return box;
}
function cut(frame, wide, { x0, y0, x1, y1 }) {
  const own = new Uint8ClampedArray((x1 - x0) * (y1 - y0) * 4);
  for (let y = y0; y < y1; y += 1) own.set(frame.subarray((y * wide + x0) * 4, (y * wide + x1) * 4), (y - y0) * (x1 - x0) * 4);
  return own;
}
function touches(frame, wide, high) {
  for (let k = 0; k < wide * high; k += 1) {
    const [x, y] = [k % wide, Math.floor(k / wide)];
    if (frame[k * 4 + 3] === 255 && (x < 1 || y < 1 || x > wide - 2 || y > high - 2)) return true;
  }
  return false;
}
