/** The steps of light around a sign: up to how far, in pixels, and how strong. */
const STEPS = [[2, 0.32], [5, 0.18], [8, 0.08]];
/** Light has no other strengths than these, so that it stays pixel art and a sheet stays small. */
const LEVELS = [0, 14, 30, 52, 82, 110, 150];
/** The dark edge around whatever is drawn. */
const EDGE = 158;
/** Only what is larger than this throws light. A spark or a line of wind would get a ring of its own. */
const LARGE = 45;

/** One picture out of what a sign has drawn: its light behind, then the dark edge, then the sign. */
export function lay({ front, back, light, isTail }, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  const far = light ? farFrom(front, w, h) : null;
  for (let k = 0; k < w * h; k += 1) {
    const [x, y] = [k % w, Math.floor(k / w)];
    const isEdge = (x > 0 && front[k - 1]) || (x < w - 1 && front[k + 1]) || (y > 0 && front[k - w]) || (y < h - 1 && front[k + w]);
    if (front[k]) out.set([...colorOf(front[k]), 255], k * 4);
    else if (isEdge && !(back[k] && isTail)) out.set([0, 0, 0, EDGE], k * 4);
    else if (back[k]) out.set([...colorOf(back[k]), back[k] >>> 24], k * 4);
    else if (far) {
      // It ends before the sheet does.
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const step = STEPS.find(([reach]) => Math.max(far[k] / light.far, 10 - edge * 1.2) <= reach);
      const alpha = step ? levelOf(step[1] * (light.k / 0.3) * 255) : 0;
      if (alpha > 0) out.set([...colorOf(light.c), alpha], k * 4);
    }
  }
  return out;
}
const colorOf = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
const levelOf = (strong) => LEVELS.reduce((a, b) => (Math.abs(b - strong) < Math.abs(a - strong) ? b : a));

/** How far each place is from what is large, measured once from above and once from below. */
function farFrom(front, w, h) {
  const size = sizes(front, w, h);
  const far = Float32Array.from(size, (many) => (many > LARGE ? 0 : 99));
  const pass = (way) => {
    for (let n = 0; n < w * h; n += 1) {
      const k = way > 0 ? n : w * h - 1 - n;
      const x = k % w;
      for (const [dx, dy, step] of [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]]) {
        const [nx, other] = [x + dx * way, k + (dy * w + dx) * way];
        if (nx >= 0 && nx < w && other >= 0 && other < w * h) far[k] = Math.min(far[k], far[other] + step);
      }
    }
  };
  pass(1);
  pass(-1);
  return far;
}
/** For each place that is drawn, how many places hang together with it. */
function sizes(front, w, h) {
  const size = new Int32Array(w * h);
  for (let start = 0; start < w * h; start += 1) {
    if (!front[start] || size[start]) continue;
    const own = [start];
    size[start] = 1;
    for (const k of own) for (const other of around(k, w, h)) {
      if (!front[other] || size[other]) continue;
      size[other] = 1;
      own.push(other);
    }
    for (const k of own) size[k] = own.length;
  }
  return size;
}
function around(k, w, h) {
  const [x, y] = [k % w, Math.floor(k / w)];
  const own = [];
  for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j += 1) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i += 1) own.push(j * w + i);
  return own;
}
