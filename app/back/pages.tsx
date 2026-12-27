import { Component, createContext, memo, type ReactElement, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  IDLE_NAVIGATION,
  UNSAFE_DataRouterDataContext as DataContext,
  UNSAFE_DataRouterNavigationContext as NavigationContext,
  UNSAFE_DataRouterStateContext as StateContext,
  UNSAFE_LocationContext as LocationContext,
  useOutlet,
} from "react-router";
import { fromOf, isHome } from "./from.ts";
import { firstPile, keyOf, type Lying, type Pile, replaced, type Stop } from "./lying.ts";
import type { Left, Moving } from "./moving.ts";
import { withoutRoot } from "../../core/language.ts";

interface Here {
  lying: Lying;
  isAsleep: boolean;
}
const HereContext = createContext<Here | null>(null);
/** Whether another page lies above this one. Then it draws nothing, hears no key and says nothing about the tab, and waits as it was left. */
export const useIsAsleep = (): boolean => useContext(HereContext)?.isAsleep ?? false;
/** What this page is in the history of the tab, and where somebody came from. */
export const useLying = (): Lying | null => useContext(HereContext)?.lying ?? null;

/** A phone with so little memory keeps one page only, in gigabytes. Browsers that don't say it have more. */
const LITTLE = 2;
/** Milliseconds after which it is brought at the latest. */
const SOON = 1_500;
/** Until it is there, or when it doesn't come, one page takes the place of the other. No page is drawn anew because it came. */
let two: typeof import("./two.ts") | null = null;
const keepsTwo = () => typeof navigator !== "undefined" && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) > LITTLE;

/**
 * The page that somebody is on. While that is a game's, the page that they opened it from stays below it, asleep, so
 * the way back is there at once and leads to the very same spot. It is let go as soon as they go on from the game to anywhere else.
 */
export function Pages() {
  const outlet = useOutlet();
  const known = useKnown();
  const { key, pathname: path, state } = known.location.location;
  const stop: Stop = { key: keyOf(key, path), path, from: fromOf(state), isHome: isHome(state), isNew: known.location.navigationType === "PUSH" };
  const [pile, setPile] = useState(() => firstPile(stop));
  const next = two ? two.goTo(pile, stop, keepsTwo()) : replaced(pile, stop);
  if (next !== pile) setPile(next);
  useTurning(setPile);
  const landed = useCallback((id: number) => setPile((now) => (now.leaves?.id === id ? { ...now, leaves: null } : now)), []);
  const lying = [next.now, next.below, next.leaves].filter((one) => one !== null).toSorted((a, b) => a.id - b.id);
  return (
    <Turns pile={next} onLand={landed}>
      {lying.map((one) => (
        <Page key={one.id} lying={one} pile={next} known={known} outlet={outlet} />
      ))}
    </Turns>
  );
}

/** The browser says at once that somebody goes back. The router says it once the server has answered, and nobody has to wait for that. */
function useTurning(setPile: (change: (pile: Pile) => Pile) => void): void {
  useEffect(() => {
    const turns = ({ state }: PopStateEvent) => setPile((pile) => two?.turnTo(pile, keyOf((state as { key?: string } | null)?.key ?? "default", withoutRoot(location.pathname))) ?? pile);
    addEventListener("popstate", turns);
    return () => removeEventListener("popstate", turns);
  }, [setPile]);
}

type ContextOf<C> = C extends React.Context<infer Value> ? Value : never;
/** What a page knows of the router. */
interface Known {
  state: ContextOf<typeof StateContext>;
  data: ContextOf<typeof DataContext>;
  navigation: ContextOf<typeof NavigationContext>;
  location: ContextOf<typeof LocationContext>;
}
function useKnown(): Known {
  const [state, data, navigation, location] = [useContext(StateContext), useContext(DataContext), useContext(NavigationContext), useContext(LocationContext)];
  return useMemo(() => ({ state, data, navigation, location }), [state, data, navigation, location]);
}

function Page({ lying, pile, known, outlet }: { lying: Lying; pile: Pile; known: Known; outlet: ReactElement | null }) {
  const role = lying === pile.now ? "now" : lying === pile.below ? "below" : "leaves";
  const isAsleep = role !== "now";
  const here = useMemo(() => ({ lying, isAsleep }), [lying, isAsleep]);
  return (
    <div className="page" data-page={lying.id} data-lies={isAsleep ? role : undefined} data-comes={lying.comes || undefined} inert={isAsleep}>
      <div className="page-in">
        <HereContext value={here}>
          <AsLeft isKnown={lying.key === pile.heard && !isAsleep} known={known}>
            {outlet}
          </AsLeft>
        </HereContext>
      </div>
    </div>
  );
}

/** A page that the router has left goes on with what it knew: its address, and what the server said for it. On its own way nobody is any more. */
const AsLeft = memo(
  function AsLeft({ isKnown, known, children }: { isKnown: boolean; known: Known; children: ReactNode }) {
    const [last, setLast] = useState({ known, children });
    if (isKnown && (last.known !== known || last.children !== children)) setLast({ known, children });
    const now = isKnown ? { known, children } : last;
    const { state, data, navigation, location } = now.known;
    const heard = useMemo(() => (isKnown || !state ? state : { ...state, navigation: IDLE_NAVIGATION }), [isKnown, state]);
    return (
      <StateContext value={heard}>
        <DataContext value={data}>
          <NavigationContext value={navigation}>
            <LocationContext value={location}>{now.children}</LocationContext>
          </NavigationContext>
        </DataContext>
      </StateContext>
    );
  },
  (before, next) => !before.isKnown && !next.isKnown,
);

/** Only a class sees the pages right before they change. */
class Turns extends Component<{ pile: Pile; onLand: (id: number) => void; children: ReactNode }> {
  #moving: Moving | null = null;
  #isGone = false;

  override getSnapshotBeforeUpdate({ pile: before }: { pile: Pile }): Left | null {
    return before === this.props.pile ? null : (this.#moving?.leaves() ?? null);
  }
  override componentDidUpdate({ pile: before }: { pile: Pile }, _state: unknown, left: Left | null) {
    const { pile } = this.props;
    if (!left) return;
    if (before.now.id !== pile.now.id) this.#moving?.turns(pile, before, left);
    // The router catches up with a page that is there already, and would scroll to where that was before.
    else if (before.now.key === pile.now.key && before.heard !== pile.heard) this.#moving?.stays(left);
  }
  override componentDidMount() {
    const bring = () => void import("./two.ts").then((module) => {
      if (this.#isGone) return;
      two = module;
      this.#moving = new module.Moving((id) => this.props.onLand(id));
    }, () => {});
    if ("requestIdleCallback" in globalThis) requestIdleCallback(bring, { timeout: SOON });
    else setTimeout(bring, SOON);
  }
  override componentWillUnmount() {
    this.#isGone = true;
    this.#moving?.ends();
  }
  override render() {
    return this.props.children;
  }
}
