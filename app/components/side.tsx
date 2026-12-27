import { type MouseEvent, useRef } from "react";
import { Link, useLocation, useNavigation, useSearchParams } from "react-router";
import { readSide, type Side, SIDES, withSide } from "../../core/catalog/query.ts";
import { isSamePage } from "../feel/path.ts";
import { noteHand } from "../wall/regrow.ts";
import { both, placeWithoutRoot } from "../../core/language.ts";

/** Whose scores count on this page. The address says it, so it lasts and can be shared. */
export function useSide(): Side {
  const [params] = useSearchParams();
  return readSide(params);
}

/** The same, but at once: also while the page that says it is still on its way. */
export function useNextSide(): Side {
  const { pathname } = useLocation();
  const going = useNavigation().location;
  const next = going && placeWithoutRoot(going);
  const shown = useSide();
  return next && isSamePage(next.pathname, pathname) ? readSide(new URLSearchParams(next.search)) : shown;
}

/** Half a ring for one side and a whole one for both, as in the rings below the covers. */
function Halves({ side }: { side: Side }) {
  return (
    <svg className="halves" viewBox="0 0 100 100" aria-hidden="true">
      <path className="critics" data-off={side === "players" || undefined} d="M43 90A41 41 0 0 1 43 10" />
      <path className="players" data-off={side === "critics" || undefined} d="M57 90A41 41 0 0 0 57 10" />
    </svg>
  );
}

/**
 * Critics, both or players: the covers of every wall on the page follow. It
 * takes the place of the address before it, so going back leaves the page
 * instead of walking through every side that someone looked at. `onPick` is for
 * a page that knows sooner than its address what else was asked for, and a
 * second switch on a page has a `label` of its own.
 */
export function SideSwitch({ onPick, label = both("Whose scores count", "Wessen Wertung zählt") }: { onPick?: (event: MouseEvent, side: Side) => void; label?: string }) {
  const here = useLocation();
  const going = useNavigation().location;
  const next = going && placeWithoutRoot(going);
  // Whoever changes something else on the page at the same time gets both.
  const { pathname, search, state } = next && isSamePage(next.pathname, here.pathname) ? next : here;
  const isOnlySide = withSide(pathname + search, "both") === withSide(here.pathname + here.search, "both");
  const side = useNextSide();
  // The click itself doesn't say it: in Firefox one made with Enter looks like one made with the mouse.
  const pressed = useRef(false);
  return (
    <nav className="side-switch" aria-label={label} data-side={side}>
      {(Object.keys(SIDES) as Side[]).map((choice) => (
        <Link
          key={choice}
          to={withSide(pathname + search, choice)}
          replace={isOnlySide}
          state={state}
          preventScrollReset
          aria-current={choice === side ? "true" : undefined}
          onPointerDown={() => (pressed.current = true)}
          onKeyDown={() => (pressed.current = false)}
          onClick={(event) => {
            noteHand(pressed.current && choice !== side);
            onPick?.(event, choice);
          }}
        >
          <Halves side={choice} />
          {SIDES[choice]}
        </Link>
      ))}
    </nav>
  );
}
