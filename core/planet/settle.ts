import { alike, type Arrows } from "./arrows.ts";
import { chance } from "./chance.ts";

/**
 * Lets all games find their place on a ball, so that alike ones lie together.
 * Games pull at those that are most like them, and push away whatever else is
 * near. These are the forces of UMAP (McInnes, Healy, Melville 2018), with
 * every game held to the ground of the ball. Each part gives others a turn,
 * because it runs for minutes.
 */

const NEIGHBOURS = 16;
const EPOCHS = 200;
/** The ball that they move on. A larger one lets groups stand further apart. */
const RADIUS = 11;
/** The shape of the pull: `1 / (1 + a * distance^(2b))`. */
const [A, B] = [1.1, 0.95];
/** For each pull so many others push. */
const PUSHES = 5;
const MOST = 4;
/** Games at a time, so that what is compared stays in the memory that is fast. */
const AT_ONCE = 256;
const ROUNDS_UNTIL_EVEN = 64;

const breathe = () => new Promise(setImmediate);

/** For each game those that are most like it, the closest first. */
export async function closestOf(arrows: Arrows, most = NEIGHBOURS): Promise<{ each: number; rows: Int32Array; likes: Float32Array }> {
  const { count } = arrows;
  const each = Math.max(0, Math.min(most, count - 1));
  const rows = new Int32Array(count * each).fill(-1);
  const likes = new Float32Array(count * each).fill(-2);
  const offer = (game: number, other: number, like: number) => {
    const from = game * each;
    if (like <= likes[from + each - 1]!) return;
    let at = from + each - 1;
    for (; at > from && likes[at - 1]! < like; at -= 1) {
      likes[at] = likes[at - 1]!;
      rows[at] = rows[at - 1]!;
    }
    likes[at] = like;
    rows[at] = other;
  };
  if (each === 0) return { each, rows, likes };
  for (let first = 0; first < count; first += AT_ONCE) {
    await breathe();
    const firstEnd = Math.min(count, first + AT_ONCE);
    for (let second = first; second < count; second += AT_ONCE) {
      const secondEnd = Math.min(count, second + AT_ONCE);
      for (let a = first; a < firstEnd; a += 1) {
        for (let b = Math.max(second, a + 1); b < secondEnd; b += 1) {
          const like = alike(arrows, a, b);
          offer(a, b, like);
          offer(b, a, like);
        }
      }
    }
  }
  return { each, rows, likes };
}

/** How strongly two games pull at each other. Each game holds on to its closest ones, whether they are very much like it or only a little. */
function pullsOf({ each, rows, likes }: Awaited<ReturnType<typeof closestOf>>, count: number) {
  const pulls = new Map<number, number>();
  const wanted = Math.log2(Math.max(2, each));
  for (let game = 0; game < count; game += 1) {
    const from = game * each;
    const nearest = 1 - likes[from]!;
    let [low, high, width] = [0, Infinity, 1];
    for (let round = 0; round < ROUNDS_UNTIL_EVEN; round += 1) {
      let sum = 0;
      for (let at = from; at < from + each; at += 1) sum += Math.exp(-Math.max(0, 1 - likes[at]! - nearest) / width);
      if (Math.abs(sum - wanted) < 1e-5) break;
      if (sum > wanted) [high, width] = [width, (low + width) / 2];
      else [low, width] = [width, high === Infinity ? width * 2 : (width + high) / 2];
    }
    for (let at = from; at < from + each; at += 1) {
      const other = rows[at]!;
      const own = Math.exp(-Math.max(0, 1 - likes[at]! - nearest) / Math.max(width, 1e-4));
      const key = Math.min(game, other) * count + Math.max(game, other);
      const before = pulls.get(key) ?? 0;
      pulls.set(key, before + own - before * own);
    }
  }
  const [ones, others, strengths] = [new Int32Array(pulls.size), new Int32Array(pulls.size), new Float32Array(pulls.size)];
  let at = 0;
  for (const [key, strength] of pulls) {
    ones[at] = Math.floor(key / count);
    others[at] = key % count;
    strengths[at] = strength;
    at += 1;
  }
  return { ones, others, strengths };
}

/** Directions, three numbers for each game. */
export async function settle(arrows: Arrows, signal?: AbortSignal): Promise<Float64Array> {
  const { count, width, values } = arrows;
  const at = new Float64Array(count * 3);
  const next = chance(2);
  // The three directions in which games differ most are a good beginning.
  for (let game = 0; game < count; game += 1) {
    for (let k = 0; k < 3; k += 1) at[game * 3 + k] = (k < width ? values[game * width + k]! : 0) + (next() - 0.5) * 0.02;
    hold(at, game, RADIUS);
  }
  if (count > 2) {
    const pulls = pullsOf(await closestOf(arrows), count);
    for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
      await breathe();
      signal?.throwIfAborted();
      pullAll(at, pulls, 1 - epoch / EPOCHS, next);
    }
  }
  for (let game = 0; game < count; game += 1) hold(at, game, 1);
  return at;
}

/** Both ends of each pull draw the other one closer and are pushed away from some others, one after the other. */
function pullAll(at: Float64Array, { ones, others, strengths }: ReturnType<typeof pullsOf>, rate: number, next: () => number): void {
  const count = at.length / 3;
  for (let step = 0; step < ones.length * 2; step += 1) {
    const [pull, isFirst] = [step >> 1, step % 2 === 0];
    if (next() > strengths[pull]!) continue;
    const one = isFirst ? ones[pull]! : others[pull]!;
    const other = isFirst ? others[pull]! : ones[pull]!;
    draw(at, one, other, rate);
    for (let push = 0; push < PUSHES; push += 1) {
      const third = Math.floor(next() * count);
      if (third !== one) away(at, one, third, rate);
    }
    hold(at, one, RADIUS);
    hold(at, other, RADIUS);
  }
}

function draw(at: Float64Array, one: number, other: number, rate: number): void {
  const [i, j] = [one * 3, other * 3];
  const [x, y, z] = [at[i]! - at[j]!, at[i + 1]! - at[j + 1]!, at[i + 2]! - at[j + 2]!];
  const square = x * x + y * y + z * z + 1e-6;
  const power = square ** B;
  const force = ((-2 * A * B * power) / square / (1 + A * power)) * rate;
  const [stepX, stepY, stepZ] = [limited(x * force), limited(y * force), limited(z * force)];
  at[i]! += stepX;
  at[i + 1]! += stepY;
  at[i + 2]! += stepZ;
  at[j]! -= stepX;
  at[j + 1]! -= stepY;
  at[j + 2]! -= stepZ;
}

const limited = (step: number) => Math.min(MOST, Math.max(-MOST, step));

function away(at: Float64Array, one: number, other: number, rate: number): void {
  const [i, j] = [one * 3, other * 3];
  const [x, y, z] = [at[i]! - at[j]!, at[i + 1]! - at[j + 1]!, at[i + 2]! - at[j + 2]!];
  const square = x * x + y * y + z * z + 1e-3;
  const force = ((2 * B) / (square * (1 + A * square ** B))) * rate;
  at[i]! += limited(x * force);
  at[i + 1]! += limited(y * force);
  at[i + 2]! += limited(z * force);
}

/** Back to the ground. */
export function hold(at: Float64Array, game: number, radius: number): void {
  const from = game * 3;
  const length = Math.hypot(at[from]!, at[from + 1]!, at[from + 2]!) || 1;
  for (let k = from; k < from + 3; k += 1) at[k]! *= radius / length;
}
