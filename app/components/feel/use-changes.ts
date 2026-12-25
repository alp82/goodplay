import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useNavigation } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { isByFeel, SEARCH } from "../../feel/path.ts";
import { amongParams, isEmptyMix, type Labels, type Mix, mixPath, readMix } from "../../feel/query.ts";
import { noteHand } from "../../wall/regrow.ts";
import { useNextSide } from "../side";
import { isByHand, isTouched } from "./flow";
import { staysHere } from "./press.ts";

/** Turns of one word that follow each other this fast are one step back. */
const ONE_TURN = 1500;
/** Marks an entry of the history that came from a change on this page, so that taking it back stays here. */
const CHANGED = { changed: true };

interface Change {
  /** The word that is being turned. Several sizes in a row are one step back. */
  turning?: string;
  /** Where the keyboard goes on when what it was on is gone: at this word, or in the field. */
  focus?: string | null;
  /** What to call words that this page hasn't heard of. */
  names?: Labels;
}

/** What a change leaves in the history. */
type Step = Partial<typeof CHANGED & { step: number }> | null;
/** The step that the browser stands at. It knows that before the page shows it, and React Router keeps it under this name. */
const standsAt = () => (history.state as { usr?: Step } | null)?.usr;

/**
 * Changes the search. Every change is a step that "back" and Ctrl+Z take back.
 * `answered` is what the page shows, and `named` what it calls the words.
 */
export function useChanges(answered: Mix, named: Labels) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const navigation = useNavigation();
  const side = useNextSide();
  // The words answer at once. The wall follows when the search has.
  const coming = navigation.location;
  const next = coming && isByFeel(coming.pathname) ? coming.search : null;
  const mix = useMemo(() => (next === null ? answered : readMix(new URLSearchParams(next))), [next, answered]);
  const [learned, setLearned] = useState<Labels>({});
  const labels = useMemo(() => ({ ...learned, ...named }), [learned, named]);
  // Whoever is faster than the page changes what they asked for last, and not what the page shows.
  const latest = useRef(mix);
  // It counts on from a step of an earlier visit.
  const steps = useRef((state as Step)?.step ?? 0);
  /** The last change, until the page shows it. */
  const underway = useRef<number | null>(null);
  /** The side that was picked last. The page may still show the one before it. */
  const picked = useRef(side);
  useEffect(() => void (picked.current = side), [side]);
  const shownStep = ((navigation.location?.state ?? state) as Step)?.step;
  /** Where the keyboard goes once this step shows. */
  const focus = useRef<{ step: number; on: string | null } | null>(null);
  useEffect(() => {
    // The page shows one step while the next one is already asked for. Taking it for the newest would lose that one.
    if (underway.current !== null && shownStep !== undefined && shownStep !== underway.current) return;
    underway.current = null;
    latest.current = mix;
    const wanted = focus.current;
    if (wanted === null || wanted.step !== shownStep) return;
    focus.current = null;
    // On a phone the field would open the keyboard.
    if (isTouched()) return;
    const at = document.activeElement;
    if (at !== document.body && !at?.closest(".without")) return;
    const word = wanted.on && document.querySelector<HTMLElement>(`[data-word="${wanted.on}"] button`);
    (word || document.querySelector<HTMLElement>(".field input"))?.focus({ preventScroll: true });
  }, [mix, shownStep]);
  const shown = useRef("");
  useEffect(() => void (shown.current = mixPath(answered)), [answered]);
  const turns = useRef<{ key: string; at: number; paths: Set<string> } | null>(null);
  useEffect(() => {
    const goesBack = () => void (underway.current = turns.current = null);
    addEventListener("popstate", goesBack);
    return () => removeEventListener("popstate", goesBack);
  }, []);
  const comes = useUndo(state as Step);

  const go = useCallback(
    (to: Mix, { turning, focus: focusOn, names }: Change = {}) => {
      const before = turns.current;
      const goesOn = turning !== undefined && before?.key === turning && performance.now() - before.at < ONE_TURN;
      const paths = goesOn ? before.paths : new Set<string>();
      // Only a step that is already in the history can be replaced.
      const replace = goesOn && paths.has(shown.current);
      turns.current = turning === undefined ? null : { key: turning, at: performance.now(), paths: paths.add(mixPath(to)) };
      latest.current = to;
      if (names) setLearned((known) => ({ ...known, ...names }));
      noteHand(isByHand());
      steps.current += 1;
      focus.current = focusOn === undefined ? null : { step: steps.current, on: focusOn };
      underway.current = steps.current;
      comes(steps.current);
      void navigate(pathFor(to, picked.current), { replace, preventScrollReset: true, state: { ...CHANGED, step: steps.current } satisfies Step });
    },
    [navigate, comes],
  );

  /** A side leaves the search as it is, but not while the page doesn't show yet what was asked for last. */
  const pickSide = (event: MouseEvent, to: Side) => {
    if (!staysHere(event)) return;
    picked.current = to;
    if (underway.current === null) return;
    event.preventDefault();
    go(latest.current, { focus: focus.current?.on });
  };

  return { mix, labels, latest, go, pickSide };
}

/** Without a sentence, a platform or a year leaves somebody at the word where they are on the planet. */
function pathFor(mix: Mix, side: Side): string {
  const { pathname } = location;
  if (!isEmptyMix(mix) || pathname === SEARCH || !isByFeel(pathname)) return mixPath(mix, { side });
  const among = String(new URLSearchParams(amongParams(mix.among)));
  return withSide(among ? `${pathname}?${among}` : pathname, side);
}

/** Ctrl+Z takes back one change for each press, also those that are still on their way. Give what it returns the number of each change. */
function useUndo(state: Step): (step: number) => void {
  const navigate = useNavigate();
  /** The last change, until the history has it. */
  const coming = useRef<number | null>(null);
  /** So often somebody pressed Ctrl+Z and nothing was taken back for it yet. */
  const undoes = useRef(0);
  const isGoingBack = useRef(false);
  const undoNext = useCallback(() => {
    const at = standsAt();
    if (coming.current === at?.step) coming.current = null;
    if (undoes.current === 0 || isGoingBack.current || coming.current !== null) return;
    undoes.current = at?.changed ? undoes.current - 1 : 0;
    if (!at?.changed) return;
    isGoingBack.current = true;
    noteHand(false);
    void navigate(-1);
  }, [navigate]);
  useEffect(undoNext, [state, undoNext]);
  useEffect(() => {
    const goesBack = () => {
      coming.current = null;
      if (!isGoingBack.current) undoes.current = 0;
      isGoingBack.current = false;
      undoNext();
    };
    const undo = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      // In a field with words in it, it takes back what was typed.
      if (event.target instanceof HTMLInputElement && event.target.value !== "") return;
      if (coming.current === null && !standsAt()?.changed) return;
      event.preventDefault();
      undoes.current += 1;
      undoNext();
    };
    addEventListener("popstate", goesBack);
    addEventListener("keydown", undo);
    return () => {
      removeEventListener("popstate", goesBack);
      removeEventListener("keydown", undo);
    };
  }, [undoNext]);
  return useCallback((step) => void (coming.current = step), []);
}
