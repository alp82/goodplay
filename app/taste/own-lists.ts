import { opinionsIn, type OwnWord, type TasteForm } from "../../core/taste/verdicts.ts";

/** The lists of "Your games", from top to bottom. */
export const OWN_LISTS = ["playing", "loved", "fine", "finished", "played", "stopped", "no"] as const satisfies readonly OwnWord[];
export type OwnListName = (typeof OWN_LISTS)[number];

/**
 * Every game that somebody has played, the newest first. What they play right
 * now and what they think of a game are two things, so a loved game that they
 * play is in both lists, and the number beside "You loved" is the same wherever
 * it stands. Of any other game the opinion says more than where they stopped, so
 * those states only count without one. The corners of the cover say the rest.
 */
export function ownLists(form: Pick<TasteForm, "games" | "states">): Record<OwnListName, number[]> {
  const lists: Record<OwnListName, number[]> = { playing: [], loved: [], fine: [], finished: [], played: [], stopped: [], no: [] };
  const opinions = new Map(opinionsIn(form).map(({ id, verdict }) => [id, verdict]));
  const states = form.states ?? [];
  for (const { id, state } of states.toReversed()) if (state !== "want" && (state === "playing" || !opinions.has(id))) lists[state].push(id);
  for (const [id, opinion] of [...opinions].toReversed()) lists[opinion].push(id);
  return lists;
}

/** Those that they want to play, the newest first, also once more. */
export const wantedIn = ({ states = [] }: Pick<TasteForm, "states">): number[] => states.filter(({ state }) => state === "want").map(({ id }) => id).toReversed();

/** Past pages keep their surviving games. A numeric offset into the shorter
 * list would skip one unseen game for each cover that left the group. */
export function pageOfList(ids: number[], past: number[][], size: number) {
  const remaining = new Set(ids);
  const previous = past.map((page) => page.filter((id) => remaining.delete(id))).filter((page) => page.length);
  const rest = [...remaining];
  const current = rest.slice(0, size);
  return { previous, current, pages: previous.length + Math.ceil(rest.length / size), more: rest.length > size };
}
