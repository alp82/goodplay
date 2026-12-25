import { opinionsIn, type OwnWord, type TasteForm } from "../../core/taste/verdicts.ts";

/** The lists of "Your games", from top to bottom. */
export const OWN_LISTS = ["playing", "loved", "fine", "finished", "played", "stopped", "no"] as const satisfies readonly OwnWord[];
export type OwnListName = (typeof OWN_LISTS)[number];

/**
 * Every game that somebody has played, in one list and never in two, the newest
 * first. What they play right now is what they look for. Of any other game the
 * opinion says more than where they stopped, so a state only counts without one.
 * The corners of the cover say the rest.
 */
export function ownLists(form: Pick<TasteForm, "games" | "states">): Record<OwnListName, number[]> {
  const lists: Record<OwnListName, number[]> = { playing: [], loved: [], fine: [], finished: [], played: [], stopped: [], no: [] };
  const opinions = new Map(opinionsIn(form).map(({ id, verdict }) => [id, verdict]));
  const states = form.states ?? [];
  const playing = new Set(states.flatMap(({ id, state }) => (state === "playing" ? [id] : [])));
  for (const { id, state } of states.toReversed()) if (state !== "want" && (state === "playing" || !opinions.has(id))) lists[state].push(id);
  for (const [id, opinion] of [...opinions].toReversed()) if (!playing.has(id)) lists[opinion].push(id);
  return lists;
}

/** Those that they want to play, the newest first, also once more. */
export const wantedIn = ({ states = [] }: Pick<TasteForm, "states">): number[] => states.filter(({ state }) => state === "want").map(({ id }) => id).toReversed();
