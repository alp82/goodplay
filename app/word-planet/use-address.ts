import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { type Location, useLocation, useNavigate, useNavigation } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import { useIsAsleep } from "../back/pages";
import { useSide } from "../components/side";
import { HOME, SEARCH } from "../feel/path.ts";
import { type Mix, mixPart, mixPath } from "../feel/query.ts";
import { wordPath } from "./groups.ts";
import { Led, STAYS } from "./led.ts";
import { type Router, useRouter } from "./use-router.ts";
import { isWord, stepsHere } from "./use-steps.ts";
import { withoutRoot } from "../../core/language.ts";

/** Marks an entry of the history that the planet made, so that going out again takes it back, and says what lies before it. */
interface FromPlanet {
  led?: true;
  from?: string;
}
/** Where somebody is on the way to, or has come to already while the page still shows the entry with that key. */
function goesFrom(key: string, { state: { location, navigation: { location: next } } }: Router): string | undefined {
  const to = next?.pathname ?? (location.key === key ? undefined : location.pathname);
  return to === undefined ? undefined : placeOf(to);
}
/** A sentence stands beside the whole planet, and leads nowhere else. */
const placeOf = (pathname: string): string => (withoutRoot(pathname) === SEARCH ? HOME : withoutRoot(pathname));

/**
 * The address follows what is open on the planet, so that a link leads there.
 * The first word is one step. From one word to the next no step comes to it, or
 * "back" would lead through all the words that somebody has passed.
 * What the planet said before it heard of another address is about the place
 * before, and changes nothing any more: whoever goes somewhere is there.
 * What the line says stays in the address wherever one goes.
 */
export function useAddress(path: string, mix: Mix) {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const router = useRouter();
  const { key } = useLocation();
  const side = useSide();
  const isAsleep = useIsAsleep();
  const [led] = useState(() => new Led());
  /** What is open now, once the planet has said it. */
  const [open, follow] = useState<string[] | null>(null);
  /** Counts how often somebody came back to the address that the page still shows, after the planet had led away from it. */
  const [returns, setReturns] = useState(0);
  const says = useEffectEvent((slugs: string[], here: string) => {
    const { location, navigation: { location: next } } = router.state;
    const goes = goesFrom(here, router);
    // Whoever has opened a game or gone forward is on the way there, and the planet follows.
    if (goes !== undefined && goes !== led.last) return;
    const [isClosed, at, state] = [slugs.length === 0, goes ?? path, location.state as FromPlanet | null];
    const to = isClosed ? placeOf(state?.from ?? HOME) : wordPath(slugs);
    if (to === at) return;
    // The word has closed because somebody goes to a group, and that has its own address.
    if (isClosed && !isWord(at)) return;
    led.leads(to);
    if (isClosed && state?.led && !next) return void navigate(-1 - stepsHere());
    const isFirst = !isClosed && !isWord(placeOf(location.pathname));
    const part = mixPart(mix);
    void navigate(to === HOME ? mixPath(mix, { side }) : withSide(part ? `${to}?${part}` : to, side), { replace: !isFirst, preventScrollReset: true, state: isFirst ? ({ led: true, from: withoutRoot(location.pathname) } satisfies FromPlanet) : state });
  });
  useEffect(() => {
    if (!open || isAsleep) return;
    const timer = setTimeout(() => says(open, key), STAYS);
    return () => clearTimeout(timer);
    // While the line leads to another sentence nothing else does. Then it is said once that one is there.
  }, [open, isAsleep, key]);
  /** Whether it was the planet that led to this address. It is asked once for each. If not, the planet hears of it now, and what it has said until then is about another place. */
  const wasLed = useCallback((to: string): boolean => {
    const was = led.shows(to);
    if (!was) follow(null);
    return was;
  }, [led]);
  const hears = useEffectEvent((next: Location | undefined) => {
    if (next?.key !== key || led.last === null) return;
    led.forgets();
    setReturns((times) => times + 1);
  });
  useEffect(() => router.subscribe(({ navigation: { location: next } }) => hears(next)), [router]);
  // The planet has asked by then, because what stands inside the page comes first.
  useEffect(() => {
    if (!navigation.location) led.rests(path);
  }, [led, path, navigation.location]);
  return { follow, wasLed, returns };
}
