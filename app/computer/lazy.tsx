import { lazy, Suspense } from "react";
import { useComputer } from "./store.ts";

const Button = lazy(() => import("./choice"));
const Estimate = lazy(() => import("./estimate"));
export function ComputerChoice({ game, fixed }: { game?: number; fixed?: boolean }) {
  const pc = useComputer();
  if (game && !pc) return null;
  return <Suspense fallback={null}><Button fixed={fixed} game={game} pc={pc} /></Suspense>;
}
export function PlanetHint({ game }: { game: number }) {
  const pc = useComputer();
  return pc && <Suspense fallback={null}><Estimate game={game} pc={pc} /></Suspense>;
}
