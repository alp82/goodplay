import type { Place } from "../word-planet/groups.ts";

export type One = { is: "cover"; file: Uint8Array; large?: Uint8Array; isOwn: boolean } | { is: "place" | "asleep"; isOwn: true };

/** All the drawing thread knows. No addresses, accounts or database. */
export interface Subject {
  kind: "game" | "word" | "group" | "all" | "top" | "you";
  words: { text: string; area: Place }[];
  year?: number;
  game?: { name: string; file: Uint8Array | null };
  around: One[];
}
