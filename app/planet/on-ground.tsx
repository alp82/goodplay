import { type ReactNode, useState } from "react";
import { useCanFly } from "./can-fly";
import * as say from "../texts/planet.ts";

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

/** A way to the same list with Tab. Leave the planet altogether so it takes no keys in the list. */
export function usePlanet<T>(map: T | null) {
  const [list, setList] = useState(false);
  const switcher = map !== null && <button type="button" className="skip planet-switch" onClick={() => setList(!list)}>{list ? say.showPlanet : say.showList}</button>;
  return { ground: list ? null : map, switcher };
}
