import { Suspense } from "react";
import { part } from "./part";
import { useComputer } from "./store.ts";

const Button = part(() => import("./choice"));
const Estimate = part(() => import("./estimate"));
/** In the line. */
export function ComputerChoice() {
  const pc = useComputer();
  return <Suspense fallback={null}><Button pc={pc} /></Suspense>;
}
export function PlanetHint({ game }: { game: number }) {
  const pc = useComputer();
  return pc && <Suspense fallback={null}><Estimate game={game} pc={pc} /></Suspense>;
}
