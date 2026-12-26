import { lazy, Suspense, type ComponentProps } from "react";
import { useComputer } from "./store.ts";

const Button = lazy(() => import("./choice"));
const Sorted = lazy(() => import("./results"));
const Estimate = lazy(() => import("./estimate"));
export const Results = (props: ComponentProps<typeof import("./results").default>) => <Suspense fallback={null}><Sorted {...props} /></Suspense>;
export function ComputerChoice({ game, fixed }: { game?: number; fixed?: boolean }) {
  const pc = useComputer();
  if (game && !pc) return null;
  return <Suspense fallback={null}><Button fixed={fixed} game={game} pc={pc} /></Suspense>;
}
export function PlanetHint({ game }: { game: number }) {
  const pc = useComputer();
  return pc && <Suspense fallback={null}><small><Estimate game={game} pc={pc} /></small></Suspense>;
}
