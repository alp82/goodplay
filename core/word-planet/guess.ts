import { type Fingerprints, FULL, UNKNOWN } from "../feel/fingerprints.ts";

/** Two aspects that go together more than this say the same, and one must not be guessed from the other. */
const THE_SAME = 0.7;
/** Keeps the sums steady where two aspects are nearly one. */
const STEADY = 0.004;

/** What is known of each game, without what isn't there: most aspects aren't. */
export interface Sparse {
  starts: Uint32Array;
  columns: Uint16Array;
  values: Float32Array;
}

export function sparseOf({ values, aspects, size }: Fingerprints): Sparse {
  const width = aspects.length;
  const isThere = (value: number) => value > 0 && value !== UNKNOWN;
  let count = 0;
  for (const value of values) if (isThere(value)) count += 1;
  const sparse = { starts: new Uint32Array(size + 1), columns: new Uint16Array(count), values: new Float32Array(count) };
  let at = 0;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const value = values[row * width + column]!;
      if (!isThere(value)) continue;
      sparse.columns[at] = column;
      sparse.values[at++] = value / FULL;
    }
    sparse.starts[row + 1] = at;
  }
  return sparse;
}

/** How aspects vary together, as a full square. */
function togetherness({ starts, columns, values }: Sparse, width: number): Float64Array {
  const size = starts.length - 1;
  const square = new Float64Array(width * width);
  const sums = new Float64Array(width);
  for (let row = 0; row < size; row += 1) {
    const [from, to] = [starts[row]!, starts[row + 1]!];
    for (let a = from; a < to; a += 1) {
      const [line, own] = [columns[a]! * width, values[a]!];
      sums[columns[a]!]! += own;
      for (let b = from; b <= a; b += 1) square[line + columns[b]!]! += own * values[b]!;
    }
  }
  for (let a = 0; a < width; a += 1) for (let b = 0; b <= a; b += 1) square[a * width + b] = square[b * width + a] = square[a * width + b]! / size - (sums[a]! * sums[b]!) / (size * size);
  return square;
}

/** Takes a square apart into a lower half that, times itself, is the square (Cholesky). Only its lower half is read. */
function halve(square: Float64Array, width: number): Float64Array {
  const half = square.slice();
  for (let a = 0; a < width; a += 1) {
    const line = a * width;
    for (let b = 0; b <= a; b += 1) {
      const other = b * width;
      let sum = half[line + b]!;
      for (let k = 0; k < b; k += 1) sum -= half[line + k]! * half[other + k]!;
      half[line + b] = a === b ? Math.sqrt(sum) : sum / half[other + b]!;
    }
  }
  return half;
}

/** Solves half * halfᵀ * x = right, in place. */
function solve(half: Float64Array, width: number, right: Float64Array): Float64Array {
  for (let a = 0; a < width; a += 1) {
    const line = a * width;
    let sum = right[a]!;
    if (sum === 0 && a < width && isZeroUpTo(right, a)) continue;
    for (let k = 0; k < a; k += 1) sum -= half[line + k]! * right[k]!;
    right[a] = sum / half[line + a]!;
  }
  for (let a = width - 1; a >= 0; a -= 1) {
    const line = a * width;
    const own = (right[a]! /= half[line + a]!);
    for (let k = 0; k < a; k += 1) right[k]! -= own * half[line + k]!;
  }
  return right;
}
const isZeroUpTo = (list: Float64Array, end: number): boolean => {
  for (let k = 0; k < end; k += 1) if (list[k] !== 0) return false;
  return true;
};

/**
 * For each of these aspects, what every other one says about it: added up over
 * what is known of a game, it is how much one would expect the aspect there. An
 * aspect that is only a yes or a no gets a "how much" that way. Whatever nearly
 * says the same is left out, or it would only repeat itself.
 */
export function guessers(sparse: Sparse, width: number, wanted: number[]): (Float64Array | null)[] {
  const square = togetherness(sparse, width);
  const spread = Float64Array.from({ length: width }, (_, a) => Math.sqrt(square[a * width + a]!));
  for (let a = 0; a < width; a += 1) square[a * width + a]! += STEADY;
  const half = halve(square, width);
  const kept = new Map<number, Float64Array>();
  const row = (of: number): Float64Array => {
    let own = kept.get(of);
    if (!own) {
      own = new Float64Array(width);
      own[of] = 1;
      kept.set(of, solve(half, width, own));
    }
    return own;
  };
  return wanted.map((own) => {
    if (own < 0 || spread[own] === 0) return null;
    const doubles: number[] = [];
    for (let b = 0; b < width; b += 1) if (b !== own && square[own * width + b]! > THE_SAME * spread[own]! * spread[b]!) doubles.push(b);
    const says = row(own).slice();
    if (doubles.length > 0) {
      const many = doubles.length;
      const small = new Float64Array(many * many);
      for (let a = 0; a < many; a += 1) for (let b = 0; b < many; b += 1) small[a * many + b] = row(doubles[a]!)[doubles[b]!]!;
      const shares = solve(halve(small, many), many, Float64Array.from(doubles, (b) => says[b]!));
      for (let a = 0; a < many; a += 1) {
        const other = row(doubles[a]!);
        for (let b = 0; b < width; b += 1) says[b]! -= shares[a]! * other[b]!;
      }
      for (const b of doubles) says[b] = 0;
    }
    const by = -says[own]!;
    for (let b = 0; b < width; b += 1) says[b]! /= by;
    says[own] = 0;
    return says;
  });
}
