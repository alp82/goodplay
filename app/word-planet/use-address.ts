import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useLocation, useNavigate, useNavigation } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import { useIsAsleep } from "../back/pages";
import { useSide } from "../components/side";
import { HOME } from "../feel/path.ts";
import { wordPath } from "./groups.ts";
import { Led } from "./led.ts";
import { isWord, stepsHere } from "./use-steps.ts";

/** A word has to stay open for so many milliseconds before the address says it. Whoever turns past it was never there. */
const STAYS = 450;
/** Marks an entry of the history that the planet made, so that going out again takes it back. */
const LED = { led: true };

/**
 * The address follows what is open on the planet, so that a link leads there.
 * The first word is one step. From one word to the next no step comes to it, or
 * "back" would lead through all the words that somebody has passed.
 * `follows` is false while the address says something else, such as a search.
 * `among` says which games may stand there, and goes along.
 */
export function useAddress(path: string, { follows, among }: { follows: boolean; among: string }) {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const { state } = useLocation() as { state: Partial<typeof LED> | null };
  const side = useSide();
  const isAsleep = useIsAsleep();
  const [led] = useState(() => new Led());
  /** What is open now, once the planet has said it. */
  const [open, follow] = useState<string[] | null>(null);
  const says = useEffectEvent((slugs: string[]) => {
    const to = slugs.length > 0 ? wordPath(slugs) : HOME;
    const goes = navigation.location?.pathname;
    // Whoever has opened a game or gone forward is on the way there, and the planet follows.
    if (goes !== undefined && goes !== led.last) return;
    if (!follows || to === (goes ?? path)) return;
    // The word has closed because somebody goes to a group, and that has its own address.
    if (slugs.length === 0 && !isWord(goes ?? path)) return;
    led.leads(to);
    const isFirst = slugs.length > 0 && !isWord(path);
    if (slugs.length === 0 && state?.led && !navigation.location) return void navigate(-1 - stepsHere());
    void navigate(withSide(among ? `${to}?${among}` : to, side), { replace: !isFirst, preventScrollReset: true, state: isFirst ? LED : state });
  });
  useEffect(() => {
    if (!open || isAsleep) return;
    const timer = setTimeout(() => says(open), STAYS);
    return () => clearTimeout(timer);
  }, [open, isAsleep]);
  /** Whether it was the planet that led to this address. It is asked once for each. */
  const wasLed = useCallback((to: string): boolean => led.shows(to), [led]);
  // The planet has asked by then, because what stands inside the page comes first.
  useEffect(() => {
    if (!navigation.location) led.rests(path);
  }, [led, path, navigation.location]);
  return { follow, wasLed };
}
