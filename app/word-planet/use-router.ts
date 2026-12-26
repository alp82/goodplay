import { useContext } from "react";
import { type Location, UNSAFE_DataRouterContext as RouterContext } from "react-router";

/** What the router knows before the page does. */
interface State {
  location: Location;
  /** `location` is where somebody is on the way to. */
  navigation: { location: Location | undefined };
}
export interface Router {
  readonly state: State;
  subscribe(hears: (state: State) => void): () => void;
}

/** The router itself. What its hooks say is as old as the page that is drawn, and on a slow computer that is a long while. */
export function useRouter(): Router {
  const around = useContext(RouterContext);
  if (!around) throw new Error("This page has no router");
  return around.router;
}
