import { useState } from "react";
import type { PlayState } from "../../core/taste/verdicts.ts";

/** Whether the game was once called "played". Its sign stays while they are here, also once it is taken back, so that nothing moves under a press. */
export function useHasPlayed(state: PlayState | undefined): boolean {
  const [has, setHas] = useState(state === "played");
  if (state === "played" && !has) setHas(true);
  return has;
}
