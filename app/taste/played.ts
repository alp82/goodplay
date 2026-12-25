import { useSyncExternalStore } from "react";
import { isPlayed } from "../../core/taste/verdicts.ts";
import { followList, ownList, useOwnWords } from "./store.ts";

/** Whether whoever looks has played this game, as far as their browser knows. The server never does. */
export const usePlayed = (id: number): boolean => useOwnWords(id).isPlayed;

const hasPlayed = (id: number): boolean => {
  const { verdicts, states } = ownList.state;
  const verdict = verdicts.get(id);
  return isPlayed({ opinion: verdict === "want" ? undefined : verdict, state: states.get(id) });
};

/** The same for many games at once, as a text that is another one only when something has changed. */
export const usePlayedOf = (ids: number[]): ReadonlySet<number> => {
  const said = useSyncExternalStore(followList, () => ids.filter(hasPlayed).join(), () => "");
  return new Set(said ? said.split(",").map(Number) : []);
};
