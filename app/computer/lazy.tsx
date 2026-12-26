import { lazy, Suspense, useSyncExternalStore, type ComponentProps } from "react";

// The whole experiment is local to the development preview.
const Picker = import.meta.env.DEV ? lazy(() => import("./prototype")) : null;
const Sorted = import.meta.env.DEV ? lazy(() => import("./results")) : null;
export const Results = (props: ComponentProps<typeof import("./results").default>) => Sorted && <Suspense fallback={null}><Sorted {...props} /></Suspense>;
const subscribe = () => () => {};
export function ComputerChoice(props: { game?: number }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return ready && Picker && <Suspense fallback={null}><Picker {...props} /></Suspense>;
}
