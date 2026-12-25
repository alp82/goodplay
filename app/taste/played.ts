import { useSyncExternalStore } from "react";
import { isPlayed } from "../../core/taste/verdicts.ts";
import { followList, ownList } from "./store.ts";

const hasPlayed = (id: number): boolean => {
  const { verdicts, states } = ownList.state;
  const verdict = verdicts.get(id);
  return isPlayed({ opinion: verdict === "want" ? undefined : verdict, state: states.get(id) });
};

/** Which of these games whoever looks has played, as far as their browser knows. The server never does. */
export const usePlayedOf = (ids: number[]): ReadonlySet<number> => {
  // As a text it is another one only when something has changed.
  const said = useSyncExternalStore(followList, () => ids.filter(hasPlayed).join(), () => "");
  return new Set(said ? said.split(",").map(Number) : []);
};
