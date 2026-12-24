import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { useLocation, useNavigate, useNavigation } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import { useSide } from "../components/side";
import { wordPath } from "./groups.ts";
import { stepsHere } from "./use-steps.ts";

/** A word has to stay open for so many milliseconds before the address says it. Whoever turns past it was never there. */
const STAYS = 450;
/** Marks an entry of the history that the planet made, so that going out again takes it back. */
const LED = { led: true };

/**
 * The address follows what is open on the planet, so that a link leads there.
 * The first word is one step. From one word to the next no step comes to it, or
 * "back" would lead through all the words that somebody has passed.
 * `follows` is false while the address says something else, such as a search.
 */
export function useAddress(path: string, follows: boolean) {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const { state } = useLocation() as { state: Partial<typeof LED> | null };
  const side = useSide();
  /** Where the planet itself has led last. It is there already. */
  const led = useRef<string | null>(null);
  const isHere = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const says = useEffectEvent((slugs: string[]) => {
    const to = slugs.length > 0 ? wordPath(slugs) : "/feel";
    // Whoever has opened a game is on the way there.
    if (navigation.location && !navigation.location.pathname.startsWith("/feel")) return;
    if (!follows || to === (navigation.location?.pathname ?? path)) return;
    led.current = to;
    const isFirst = slugs.length > 0 && !isWord(path);
    if (slugs.length === 0 && state?.led && !navigation.location) return void navigate(-1 - stepsHere());
    void navigate(withSide(to, side), { replace: !isFirst, preventScrollReset: true, state: isFirst ? LED : state });
  });
  const follow = useCallback((slugs: string[]) => {
    clearTimeout(timer.current);
    if (isHere.current) timer.current = setTimeout(() => says(slugs), STAYS);
  }, []);
  // The planet says that nothing is open any more when it goes, and that is after this.
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  /** Whether it was the planet that led to this address. It is asked once for each. */
  const wasLed = useCallback((to: string): boolean => {
    const isIt = led.current === to;
    led.current = null;
    return isIt;
  }, []);
  return { follow, wasLed };
}

const isWord = (path: string) => path !== "/feel" && !path.startsWith("/feel/words/");
