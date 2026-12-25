import { useEffect, useState } from "react";
import { useNavigationType } from "react-router";

/** Whether this tab has shown a planet since its page was loaded. */
let hasShown = false;

/** Whether somebody returns to where they were: with "back", or by loading the same page again. Whoever follows a link or types the address begins anew, also in a tab that has been there before. */
export function useComesBack(): boolean {
  const isBack = useNavigationType() === "POP";
  // The page that a browser loads first counts as "back", too, whatever led there.
  const [isFirst] = useState(() => typeof document !== "undefined" && !hasShown && (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "navigate");
  useEffect(() => void (hasShown = true), []);
  return isBack && !isFirst;
}
