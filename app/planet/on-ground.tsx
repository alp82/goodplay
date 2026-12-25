import type { ReactNode } from "react";
import { useCanFly } from "./can-fly";

const isServer = typeof document === "undefined";

/**
 * What a planet shows as a list, for whoever has none: no scripts, no graphics
 * card, or a search engine. The server always sends it. Where the planet can
 * be there the browser leaves it as it came, unseen and without its scripts,
 * and builds it only when the planet gives up.
 */
export function OnGround({ hasPlanet, children }: { hasPlanet: boolean; children: ReactNode }) {
  const canFly = useCanFly();
  if (hasPlanet && canFly && !isServer) return <div key="unseen" className="planet-list" dangerouslySetInnerHTML={{ __html: "" }} suppressHydrationWarning />;
  return <div key="list" className="planet-list">{children}</div>;
}
