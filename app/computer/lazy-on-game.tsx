import { Suspense } from "react";
import { part } from "./part";
import { useComputer } from "./store.ts";

const Button = part(() => import("./on-game"));
/** On the page of a game, for whoever has chosen a computer. */
export function OnYourComputer({ game }: { game: number }) {
  const pc = useComputer();
  return pc && <Suspense fallback={null}><Button game={game} pc={pc} /></Suspense>;
}
