/**
 * The numbers of an answer or a calculation look wrong. Whoever throws this has
 * stored nothing of it, so the last good state stays until a later try looks
 * right or a person says that it is.
 */
export class Doubt extends Error {}

/** Fewer than this can always be lost. In a small catalog every game is a large share. */
const FEW = 4;

/** Whether more is gone than one should believe without asking. */
export function tooMany(gone: number, of: number, share: number): boolean {
  return gone > Math.max(FEW, of * share);
}

export function count(value: number): string {
  return value.toLocaleString("en");
}
