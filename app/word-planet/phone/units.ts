/** A round of numbers that lie further apart in some places: `of` says how far along a number is, and `back` which one lies there. */
export interface Units {
  of(at: number): number;
  back(unit: number): number;
  all: number;
}

/** Each number is as far from the next as any other. */
export const plainly = (all: number): Units => ({ all, of: (at) => at, back: (unit) => unit });

/** So many numbers with some more room before each of those in `firsts`. */
export function gapped(firsts: number[], n: number, gap: number): Units {
  /** How many of them begin at that number or before it. */
  const begun = (k: number) => {
    let [low, high] = [0, firsts.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (firsts[middle]! <= k) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const all = n + firsts.length * gap;
  const place = (k: number) => {
    const rounds = Math.floor(k / n);
    const own = k - rounds * n;
    return rounds * all + own + begun(own) * gap;
  };
  const of = (at: number) => {
    const k = Math.floor(at);
    return place(k) + (at - k) * (place(k + 1) - place(k));
  };
  return {
    all, of,
    back(unit) {
      let [low, high] = [Math.floor(unit / all) * n - 1, Math.floor(unit / all) * n + n + 1];
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (place(middle) <= unit) low = middle;
        else high = middle;
      }
      return low + (unit - place(low)) / (place(low + 1) - place(low));
    },
  };
}

/** Parts of a round that are all as long, however many numbers each has. The middle of part i lies at i. */
export function evenly(parts: { from: number; to: number }[], n: number): Units {
  const many = parts.length;
  return {
    all: many,
    of(at) {
      const rounds = Math.floor((at + 0.5) / n);
      const rest = at + 0.5 - rounds * n;
      const i = Math.max(0, parts.findLastIndex(({ from }) => from <= rest));
      const { from, to } = parts[i]!;
      return rounds * many + i + (rest - from) / (to - from) - 0.5;
    },
    back(unit) {
      const rounds = Math.floor((unit + 0.5) / many);
      const rest = unit + 0.5 - rounds * many;
      const i = Math.min(many - 1, Math.floor(rest));
      const { from, to } = parts[i]!;
      return rounds * n + from + (rest - i) * (to - from) - 0.5;
    },
  };
}

/** Between two of them, each on its own measure of the same round of `n`. */
export function mixed(a: Units, b: Units, t: number, n: number): Pick<Units, "of" | "back"> {
  const of = (at: number) => ((1 - t) * n * a.of(at)) / a.all + (t * n * b.of(at)) / b.all;
  return {
    of,
    back(unit) {
      if (t === 0) return a.back((unit * a.all) / n);
      if (t === 1) return b.back((unit * b.all) / n);
      let [low, high] = [unit - n, unit + n];
      for (let k = 0; k < 44; k += 1) {
        const middle = (low + high) / 2;
        if (of(middle) < unit) low = middle;
        else high = middle;
      }
      return (low + high) / 2;
    },
  };
}
