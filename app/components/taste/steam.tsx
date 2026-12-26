import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import type { Library } from "../../../core/steam/library.ts";
import { useIsAsleep } from "../../back/pages";
import { ownList } from "../../taste/store.ts";
import { askSteam } from "../../taste/ask.ts";
import { SteamIcon } from "../steam-icon";

const messages = {
  private: "Your Steam games look private.",
  empty: "Steam showed no games.",
  hidden: "Steam showed no hours played.",
  unmatched: "We couldn’t find those games here.",
  offline: "Steam didn’t answer. Try again later.",
  cancelled: "No games imported from Steam.",
  busy: "Please try Steam again later.",
  changed: "The catalog changed. Reload this page.",
  done: "No more Steam games to rate.",
};

/** Only for this visit to the start, even in a tab restored from the back/forward cache. */
export function useSteam(starts: boolean, ready: boolean) {
  // A reload can interrupt a one-use return. Keep only that fact in this
  // history entry until the answer arrives, never the ticket or the games.
  const { state, search } = useLocation();
  const [answer, setAnswer] = useState<Library | { status: "changed" } | "waiting" | null>(state?.steamPending ? { status: "cancelled" } : null);
  const pending = useRef<AbortController | null>(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const returned = params.get("steam");
  const clear = () => {
    pending.current?.abort();
    pending.current = null;
    setAnswer(null);
  };
  const bring = (step = "start") => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setAnswer("waiting");
    void askSteam(step, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if ("login" in result) location.assign(result.login);
      else setAnswer(result);
    }).catch(() => {
      if (!controller.signal.aborted) setAnswer({ status: "offline" });
    }).finally(() => {
      if (pending.current === controller) pending.current = null;
    });
  };
  const leave = useEffectEvent(clear);
  // Back restores a finished row. An unfinished trip must never navigate
  // away from a game or fill the row while the start sleeps underneath.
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
    // Removing the selector must not start another cookie-based account check.
    void navigate({ search: query.toString() }, { replace: true, defaultShouldRevalidate: false, state: claim ? { steamPending: true } : null });
    if (claim && ownList.state.link?.is !== "joining") bring(returned);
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
    <button type="button" className="bring-steam" onClick={onClick} data-stop="" aria-label="Connect Steam to import my games" title="Your visible Steam games and hours, just this once">
      <SteamIcon />
      <span>Connect Steam<small>Import my games</small></span>
    </button>
  );
}

export function hours(minutes: number) {
  return minutes < 60 ? "<1 h" : Math.floor(minutes / 60).toLocaleString("en") + " h";
}

export function useSteamPage(steam: ReturnType<typeof useSteam> | null, unwanted: ReadonlySet<number>, seats: number) {
  const [offset, setOffset] = useState(0);
  const library = steam?.answer;
  const result = library && library !== "waiting" ? library : null;
  const played = useMemo(() => result?.status === "played" ? result.games.filter(({ id }) => !unwanted.has(id)) : [], [result, unwanted]);
  const from = offset < played.length ? offset : 0;
  const page = useMemo(() => played.slice(from, from + seats), [played, from, seats]);
  const more = from + seats < played.length;
  const message = result?.status === "played" ? !page.length && messages.done : result && messages[result.status];
  const advance = () => setOffset(more ? from + seats : 0);
  const label = !page.length ? "Other games" : more ? "More games" : from ? "First games" : null;
  const button = steam && (page.length || library === "waiting" ? (
    <button type="button" className="bring-steam" onClick={steam.clear} data-stop="">{page.length ? "Usual games" : "Cancel"}</button>
  ) : <SteamButton onClick={() => { setOffset(0); steam.bring(); }} />);
  const status = page.length ? (
    <p className="from-steam">Hours played on <a href="https://store.steampowered.com/" title="Hours from Valve’s Steam Web API, as provided and without warranty">Steam</a></p>
  ) : (message || library === "waiting") && <output className="from-steam">{message || "Importing your Steam games …"}</output>;
  return { page, button, status, advance, label };
}
