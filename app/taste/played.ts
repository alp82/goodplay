import { useSyncExternalStore } from "react";
import { isPlayed } from "../../core/taste/played.ts";
import { followList, ownList, useVerdict } from "./store.ts";

/** Whether whoever looks has played this game, as far as their browser knows. The server never does. */
export const usePlayed = (id: number): boolean => isPlayed(useVerdict(id));

/** The same for many games at once, as a text that is another one only when something has changed. */
export const usePlayedOf = (ids: number[]): ReadonlySet<number> => {
  const said = useSyncExternalStore(followList, () => ids.filter((id) => isPlayed(ownList.state.verdicts.get(id))).join(), () => "");
  return new Set(said ? said.split(",").map(Number) : []);
};
