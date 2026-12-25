import type { Play } from "./play.ts";

/** Breaks a name where both lines are about as long. */
export function broken({ glass }: Pick<Play, "glass">, text: string, size: number, room: number): string[] {
  const all = text.split(" ");
  if (all.length < 2 || glass.measure(text, size) <= room) return [text];
  const pairs = all.slice(1).map((_, k) => [all.slice(0, k + 1).join(" "), all.slice(k + 1).join(" ")]);
  const long = (pair: string[]) => Math.max(...pair.map((one) => glass.measure(one, size)));
  return pairs.reduce((best, pair) => (long(pair) < long(best) ? pair : best));
}
