import { sync } from "../../account/keep.ts";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { EMPTY_FORM } from "../../../core/taste/verdicts.ts";
import type { Imported } from "../../../core/taste/imported.ts";
import type { Library } from "../../../core/steam/library.ts";
import { useIsAsleep } from "../../back/pages";
import { ownList, useTaste } from "../../taste/store.ts";
import { askSteam } from "../../taste/ask-steam.ts";
import { useAnswer } from "../../taste/ask.ts";
import { SteamIcon } from "../steam-icon";
import { setPlatforms } from "../../taste/platforms.ts";
import * as say from "../../texts/steam.tsx";

// A different person can sign in to GoodPlay in another tab during OpenID.
// Keep the platforms with the existing visit marker, never a Steam identifier.
const PLATFORM = "goodplay.steam-platform";
const VISIT = "goodplay.steam-visit";
const visit = () => {
  const { link } = ownList.state;
  return link?.is === "in" ? link.visit ?? "signed in" : "guest";
};

function returningVisit() {
  try {
    const before = sessionStorage.getItem(VISIT);
    const platforms = new URLSearchParams(sessionStorage.getItem(PLATFORM) ?? "").getAll("platform");
    sessionStorage.removeItem(VISIT);
    sessionStorage.removeItem(PLATFORM);
    return before === visit() ? { platforms } : null;
  } catch {
    return null;
  }
}

/** Only a completed import reaches the list. Leaving during the trip cancels it. */
export function useSteam(starts: boolean, ready: boolean, chosen: string[]) {
  // A reload can interrupt a one-use return. Keep only that fact in this
  // history entry until the answer arrives, never the ticket or the games.
  const { state, search } = useLocation();
  const [answer, setAnswer] = useState<Exclude<Library, { status: "played" }> | { status: "changed" } | "waiting" | null>(state?.steamPending ? { status: "cancelled" } : null);
  const pending = useRef<AbortController | null>(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const returned = params.get("steam");
  const clear = () => {
    pending.current?.abort();
    pending.current = null;
    setAnswer(null);
  };
  const bring = (step = "start", platforms = chosen) => {
    if (pending.current) return;
    const basis = ownList.state;
    const { link, steam } = basis;
    const controller = new AbortController();
    pending.current = controller;
    setAnswer("waiting");
    void askSteam(step, controller.signal).then(async (result) => {
      if (controller.signal.aborted) return;
      if (!ownList.current(link) || ownList.state.steam.revision !== steam.revision) return setAnswer({ status: "cancelled" });
      if ("login" in result) {
        sessionStorage.setItem(VISIT, visit());
        const savedChoices = new URLSearchParams();
        setPlatforms(savedChoices, platforms);
        sessionStorage.setItem(PLATFORM, savedChoices.toString());
        return location.assign(result.login);
      }
      if (result.status !== "played") return setAnswer(result);
      const brought = Date.now();
      const saved = await sync.steam(result.games.map(({ id, minutes }) => [id, minutes, brought]), "import", basis);
      if (controller.signal.aborted) return;
      if (!saved) return setAnswer({ status: "cancelled" });
      const next = new URLSearchParams({ show: "rated" });
      setPlatforms(next, platforms);
      void navigate({ search: next.toString() }, { replace: step !== "start", defaultShouldRevalidate: false });
    }).catch(() => {
      if (!controller.signal.aborted) setAnswer({ status: "offline" });
    }).finally(() => {
      if (pending.current === controller) pending.current = null;
    });
  };
  const leave = useEffectEvent(clear);
  // An unfinished trip must never navigate away from an opened game.
  const asleep = useIsAsleep();
  useLayoutEffect(() => {
    if (asleep && pending.current) leave();
  }, [asleep]);
  useLayoutEffect(() => {
    if (!starts) return;
    const hide = () => leave();
    addEventListener("pagehide", hide);
    return () => {
      removeEventListener("pagehide", hide);
      leave();
    };
  }, [starts]);
  const comeBack = useEffectEvent(() => {
    const query = new URLSearchParams(params);
    query.delete("steam");
    const claim = returned && /^[a-f0-9]{48}$/.test(returned);
    const same = returningVisit();
    if (same) setPlatforms(query, same.platforms);
    // Removing the selector must not start another cookie-based account check.
    void navigate({ search: query.toString() }, { replace: true, defaultShouldRevalidate: false, state: claim ? { steamPending: true } : null });
    if (same && claim && ownList.state.link?.is !== "joining") bring(returned, same.platforms);
    else setAnswer({ status: returned === "offline" ? "offline" : "cancelled" });
  });
  useEffect(() => {
    if (asleep || !ready || !starts || !returned) return;
    const timer = setTimeout(comeBack, 0);
    return () => clearTimeout(timer);
  }, [asleep, ready, returned, starts]);
  useEffect(() => {
    if (asleep || !ready || !state?.steamPending || ownList.state.link?.is === "joining") return;
    // On reload WebKit rejects the fetch before pagehide. A network failure
    // alone therefore cannot tell us that the person saw the result.
    if (answer === "waiting" || answer?.status === "offline") return;
    void navigate({ search }, { replace: true, defaultShouldRevalidate: false, preventScrollReset: true });
  }, [answer, asleep, navigate, ready, search, state]);
  return { answer: ready ? answer : null, bring, clear };
}

export function SteamButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="bring-steam" onClick={onClick} data-stop="" aria-label={say.connectSteamLabel} title={say.connectSteamTitle}>
      <SteamIcon />
      <span>{say.connectSteam}<small>{say.importMine}</small></span>
    </button>
  );
}

export const hours = say.hours;

/** Fetch only the covers on display. The order and hours come from the same
 * saved list on the start and in Your games. No hours go to the cards route. */
export function useSteamCards(entries: Imported[]) {
  const games = entries.map(([id]) => id);
  const answer = useAnswer("cards", games.length ? EMPTY_FORM : null, { games });
  const cards = useMemo(() => new Map(answer.data?.map((card) => [card.id, card])), [answer.data]);
  const displayed = useMemo(() => entries.flatMap(([id, minutes]) => {
    const card = cards.get(id);
    return card ? [{ ...card, minutes }] : [];
  }), [cards, entries]);
  return { answer, displayed };
}

export function SteamCredit() {
  return <>{say.hoursOn}<a href="https://store.steampowered.com/" title={say.hoursFrom}>Steam</a></>;
}

export function useSteamPage(steam: ReturnType<typeof useSteam> | null, unwanted: ReadonlySet<number>, seats: number) {
  const { steam: { games } } = useTaste();
  const [offset, setOffset] = useState(0);
  const [usual, setUsual] = useState(false);
  const result = steam?.answer;
  const played = useMemo(() => usual || result ? [] : games.filter(([id]) => !unwanted.has(id)), [games, result, unwanted, usual]);
  const from = offset < played.length ? offset : 0;
  const entries = useMemo(() => played.slice(from, from + seats), [played, from, seats]);
  const { displayed: page } = useSteamCards(entries);
  const more = from + seats < played.length;
  const advance = () => setOffset(more ? from + seats : 0);
  const label = !page.length ? say.otherGames : more ? say.moreGames : from ? say.firstGames : null;
  const button = page.length ? (
    <button type="button" className="bring-steam" onClick={() => setUsual(true)} data-stop="">{say.usualGames}</button>
  ) : steam && result === "waiting" ? (
    <button type="button" className="bring-steam" onClick={steam.clear} data-stop="">{say.cancel}</button>
  ) : null;
  const status = page.length ? <p className="from-steam"><SteamCredit /></p> : result ? (
    <output className="from-steam">{result === "waiting" ? say.importing : say.steam[result.status]}</output>
  ) : null;
  return { page, button, status, advance, label };
}
