import { lazy, type MouseEvent, type ReactNode, type RefObject, Suspense, use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { again } from "../components/again.ts";
import { Link, useNavigate } from "react-router";
import type { GameCard } from "../../core/catalog/search.ts";
import { withSide } from "../../core/catalog/query.ts";
import { staysHere } from "../components/feel/press.ts";
import { Icon } from "../components/icons";
import { useSide } from "../components/side";
import { Sign } from "../planet/sign";
import { Nonce } from "../policy.ts";
import { rememberOpened } from "../wall/opening.ts";
import { type From, HOME } from "./from.ts";
import { goesBack } from "./goes-back.ts";
import { useIsAsleep, useLying } from "./pages";
import "./way.css";
import * as say from "../texts/game.ts";
import { allGames } from "../texts/frame.tsx";

const Row = lazy(again(() => import("./row")));

type Game = Pick<GameCard, "id">;
/** The name of the part of the planet where the game hangs, or null when it has no place there. */
type Region = { name: string | null } | null;

/** Only the browser knows where somebody came from. Before React has asked it, a page would say something else for a moment. */
const SAYS_IT = 'if(history.state&&history.state.usr&&history.state.usr.from)document.documentElement.dataset.from=""';
const useIsHere = (): boolean => useSyncExternalStore(() => () => {}, () => true, () => false);

interface Way {
  name: string;
  to: string;
  /** Where the game hangs on the planet of all games. */
  away: string;
  from: From | null;
  goes: (event: MouseEvent) => void;
}

/** Where this game was opened, by the name that it has there. Whoever comes from outside gets the place where it hangs among those that are like it. */
export function useWayBack({ id }: Game, region: Region): Way {
  const [side, lying, isHere, navigate] = [useSide(), useLying(), useIsHere(), useNavigate()];
  const from = isHere ? (lying?.from ?? null) : null;
  const place = region?.name ?? allGames;
  const away = withSide(region ? `/games?at=${id}` : "/games", side);
  const goes = (event: MouseEvent) => {
    if (!from || event.button !== 0 || !staysHere(event)) return;
    event.preventDefault();
    goesBack(navigate);
  };
  return { name: from?.name || place, to: from?.path ?? away, away, from, goes };
}

function Says({ way, children }: { way: Way; children?: ReactNode }) {
  return (
    <>
      {way.from ? <Icon name="back" /> : <Sign name="planet" />}
      <span className="visually-hidden">{way.from ? say.backTo : say.to}</span>
      {children}
    </>
  );
}

/** The cover leads back, and above it stands where to. Under a hand the covers light up that hang beside it there. */
export function WayBack({ game, region }: { game: Game; region: Region }) {
  const way = useWayBack(game, region);
  const isRowWanted = useLater();
  const [isMeant, setMeant] = useState(false);
  const { from, name, to, goes } = way;
  // After a reload only this page still knows which cover it was.
  useEffect(() => {
    if (from?.list) rememberOpened(from.list, game.id);
  }, [from, game.id]);
  const link = useRef<HTMLAnchorElement>(null);
  useEscape(link);
  const nonce = use(Nonce);
  return (
    <>
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SAYS_IT }} />
      <Link ref={link} className="way-back" data-known={useIsHere() || undefined} to={to} state={HOME} onClick={goes} onFocus={() => setMeant(true)} data-stop="">
        <span className="way-says">
          <Says way={way}>
            <b>{name}</b>
          </Says>
        </span>
      </Link>
      {isRowWanted && (
        <Suspense>
          <Row game={game.id} from={from} hasPlace={region !== null} isMeant={isMeant} />
        </Suspense>
      )}
    </>
  );
}

/** The same way for whoever has scrolled on and doesn't see the cover any more. */
export function WayRound({ game, region }: { game: Game; region: Region }) {
  const way = useWayBack(game, region);
  const link = useRef<HTMLAnchorElement>(null);
  const [isOn, setOn] = useState(false);
  useEffect(() => {
    const top = link.current?.closest(".page")?.querySelector(".way-back");
    if (!top) return;
    const sees = new IntersectionObserver(([entry]) => entry && setOn(!entry.isIntersecting));
    sees.observe(top);
    return () => sees.disconnect();
  }, []);
  return (
    <Link ref={link} className="way-round" data-on={isOn || undefined} to={way.to} state={HOME} onClick={way.goes} data-stop="">
      <Says way={way}>
        <span className="visually-hidden">{way.name}</span>
      </Says>
    </Link>
  );
}

/** What isn't needed for the page itself comes once the browser has time for it. */
function useLater(): boolean {
  const [isLater, setLater] = useState(false);
  useEffect(() => {
    const now = () => setLater(true);
    if (!("requestIdleCallback" in globalThis)) {
      const timer = setTimeout(now, 600);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(now, { timeout: 2_000 });
    return () => cancelIdleCallback(idle);
  }, []);
  return isLater;
}

/** Whatever is open closes first, and in a field Escape belongs to the field. */
const HOLDS_KEYS = 'dialog[open], :popover-open, .page:not([data-lies]) [aria-expanded="true"], .search-form:focus-within, input:focus, textarea:focus, select:focus';

/** Escape leads out of a game as it leads out of a word on the planet. */
function useEscape(link: RefObject<HTMLElement | null>): void {
  const isAsleep = useIsAsleep();
  useEffect(() => {
    if (isAsleep) return;
    const press = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || event.isComposing || document.querySelector(HOLDS_KEYS)) return;
      link.current?.click();
    };
    addEventListener("keydown", press, { capture: true });
    return () => removeEventListener("keydown", press, { capture: true });
  }, [isAsleep, link]);
}
