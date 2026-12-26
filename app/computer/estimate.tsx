import { useEffect, useState } from "react";
import type { Verdict } from "./data.ts";
import { words } from "./hint.ts";
import type { Choice } from "./parts.ts";
import { ask } from "./store.ts";

export default function Estimate({ game, pc }: { game: number; pc: Choice }) {
  const [result, answer] = useState<{ pc: Choice; game: number; hint: Verdict }>();
  useEffect(() => {
    const controller = new AbortController();
    const say = (hint: Verdict) => {
      if (!controller.signal.aborted) answer({ pc, game, hint });
    };
    // A pointer passing over a whole row asks only about the cover it rests on.
    const timer = setTimeout(() => {
      void ask<Verdict>("/game?id=" + game, pc, controller.signal).then(say, () => say(null));
    }, 140);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [pc, game]);
  return result?.pc === pc && result.game === game ? words(result.hint) : "…";
}
