import type { Taken } from "../../core/taste/changes.ts";
import type { Imported } from "../../core/taste/imported.ts";
import { idsIn } from "../../core/taste/verdicts.ts";
import type { Problem, SteamChange } from "../taste/imported.ts";
import type { Says } from "../taste/list.ts";
import { games } from "./words.ts";

const REASONS: Record<Problem, string> = {
  offline: " yet, because there was no answer",
  off: ", because imports are off right now",
  full: ", because there would be too many",
  changed: ", because yours changed on another device",
};
/** What the account doesn't have, or still has, and why. */
export function waitsText({ is, games: { length }, problem }: SteamChange) {
  if (!problem) return "";
  const what = is === "undo" ? "That isn’t undone" : !length ? "Your Steam games aren’t removed" :
    `${length.toLocaleString("en")} Steam ${length === 1 ? "game isn’t" : "games aren’t"} in your account`;
  return `${what}${REASONS[problem]}.`;
}

/** What this browser added to an account. It is said once the account has confirmed all that it takes. */
export interface Joined {
  hadNone: boolean;
  words: Taken;
}

/** What to say about it, or null when nothing was added. `left` is how many games from Steam the account doesn't have. */
export function joinedText({ hadNone, words }: Joined, added: Imported[], left: number): Says | null {
  const ids = idsIn(words);
  for (const [id] of added) ids.add(id);
  if (ids.size === 0 && words.traits.length === 0) return null;
  const but = left ? `, but not ${left.toLocaleString("en")} from Steam` : "";
  // There was nothing to join it with, so there is nothing to take back.
  if (hadNone) return { says: `${ids.size === 1 ? "Your game is" : `Your ${games(ids.size)} are`} in your account now${but}`, undone: true, toSteam: left > 0 };
  return { says: (ids.size > 0 ? `Added ${games(ids.size)} from this browser` : "Added what you said in this browser") + but, toSteam: left > 0 };
}
