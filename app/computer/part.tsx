import { type ComponentType, lazy } from "react";
import { goesWithout } from "./store.ts";

/** A part that comes later. When it doesn't, there is nothing in its place, and the page is the one without a computer. */
export const part = <Props,>(bring: () => Promise<{ default: ComponentType<Props> }>) => lazy(() => bring().catch(() => {
  goesWithout();
  return { default: (() => null) as ComponentType<Props> };
}));
