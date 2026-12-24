// Chance that comes out the same every time, and the curves that the landscape is made of.

export const clamp = (value) => Math.min(1, Math.max(0, value));

export function smooth(from, to, value) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Perlin's noise: soft hills between about -1 and 1, one for each unit. */
export function noiseFrom(seed) {
  const random = randomFrom(seed);
  const order = Array.from({ length: 256 }, (_, at) => at);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const place = Uint8Array.from({ length: 512 }, (_, at) => order[at & 255]);
  const across = Float32Array.from({ length: 256 }, (_, at) => Math.cos((at / 128) * Math.PI));
  const down = Float32Array.from({ length: 256 }, (_, at) => Math.sin((at / 128) * Math.PI));
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - left, y - top];
    const corner = (i, j) => {
      const at = place[place[(left + i) & 255] + ((top + j) & 255)];
      return across[at] * (u - i) + down[at] * (v - j);
    };
    const above = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * ease(u);
    const below = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * ease(u);
    return 1.5 * (above + (below - above) * ease(v));
  };
}

/** Large hills with smaller ones on them, and so on. */
export function layered(noise, x, y, layers) {
  let [sum, part] = [0, 0.5];
  for (let i = 0; i < layers; i++) {
    sum += part * noise(x, y);
    x = x * 2.02 + 3.1;
    y = y * 2.02 + 1.7;
    part *= 0.5;
  }
  return sum;
}

/** The same with sharp ridges, and the finer ones only where there is a ridge already. */
export function ridged(noise, x, y, layers) {
  let [sum, part, weight, often] = [0, 0.5, 1, 1];
  for (let i = 0; i < layers; i++) {
    const ridge = (1 - Math.abs(noise(x * often + i * 17.3, y * often - i * 9.1))) ** 2 * weight;
    weight = clamp(ridge * 1.9);
    sum += ridge * part;
    often *= 2.03;
    part *= 0.5;
  }
  return sum;
}
