import { useEffect, useState } from "react";
import { useLocation, useNavigationType } from "react-router";

/** Whether this tab has shown a planet since its page was loaded. */
let hasShown = false;

/** Marks a way that leads back: the door from Charts to the planet. */
export const BACK = { back: true };

/** Whether somebody returns to where they were: with "back" or through the door, or by loading the same page again. Whoever follows a link or types the address begins anew, also in a tab that has been there before. */
export function useComesBack(): boolean {
  const { state } = useLocation() as { state: Partial<typeof BACK> | null };
  const isBack = useNavigationType() === "POP" || state?.back === true;
  // The page that a browser loads first counts as "back", too, whatever led there.
  const [isFirst] = useState(() => typeof document !== "undefined" && !hasShown && (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "navigate");
  useEffect(() => void (hasShown = true), []);
  return isBack && !isFirst;
}
