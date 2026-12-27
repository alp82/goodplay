import { Suspense } from "react";
import { part } from "./part";
import { useComputer } from "./store.ts";

const Estimate = part(() => import("./estimate"));
export function PlanetHint({ game }: { game: number }) {
  const pc = useComputer();
  return pc && <Suspense fallback={null}><Estimate game={game} pc={pc} /></Suspense>;
}
