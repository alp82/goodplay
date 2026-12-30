import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import type { FilterOption } from "../../../core/catalog/overview.ts";
import { LANGUAGES } from "../../../core/language.ts";
import { useTaste } from "../../taste/store.ts";
import * as say from "../../texts/taste.tsx";
import { savesPlayed } from "../../texts/steam.tsx";
import { setPlatforms } from "../../taste/platforms.ts";
import { Platforms } from "./platforms";
import { LanguageLink } from "../languages";
import { SteamIcon } from "../steam-icon";
import { SKIPPED } from "./known-before";
import { SteamButton } from "./steam";
import "../../setup.css";

function firstVisit() {
  try {
    return !localStorage.getItem(SKIPPED);
  } catch {
    return true;
  }
}

/** Don't move the covers under a hand on the first rating. Only decide once, when the list is here. */
export function useSetup(ready: boolean, starts: boolean, chosen: string[], waiting: boolean) {
  const { form, steam } = useTaste();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const [first, setFirst] = useState<boolean | null>(null);
  if (ready && first === null) setFirst(!form.games.length && !form.states?.length && !steam.games.length && firstVisit());
  const opened = params.has("setup");
  // Only the browser remembers an interrupted trip. Wait for hydration to read its history.
  const busy = params.has("steam") || (ready && state?.steamPending === true) || waiting;
  const visible = !busy && (opened || (starts && (first ?? true)));
  const change = (value: string[] | boolean) => {
    const next = new URLSearchParams(params);
    if (Array.isArray(value)) setPlatforms(next, value);
    else if (value) next.set("setup", "1");
    else next.delete("setup");
    setParams(next, { replace: true, state, preventScrollReset: true, defaultShouldRevalidate: false });
  };
  const dismiss = () => {
    setFirst(false);
    try {
      localStorage.setItem(SKIPPED, "1");
    } catch {
      // The choice lasts for this page.
    }
  };
  const { moveFocus, panel, button } = useSetupFocus(visible);
  const close = () => {
    moveFocus();
    dismiss();
    if (opened) change(false);
  };
  const open = () => {
    moveFocus();
    change(true);
    scrollTo(0, 0);
  };
  return { visible, busy, first: first ?? !opened, panel, button, open, close, dismiss, chosen, choose: (value: string[]) => change(value) };
}

/** Opening with the keyboard takes focus into setup, closing it takes focus back. */
function useSetupFocus(visible: boolean) {
  const focus = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!focus.current) return;
    focus.current = false;
    (visible ? panel : button).current?.focus({ preventScroll: true });
  }, [visible]);

  const moveFocus = () => {
    focus.current = true;
  };
  return { moveFocus, panel, button };
}

type SetupState = ReturnType<typeof useSetup>;

export function Setup({ setup, platforms, bring }: { setup: SetupState; platforms: FilterOption[]; bring: (() => void) | null }) {
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && !setup.panel.current?.querySelector(":popover-open")) setup.close();
  });
  // It hears before it gets the focus, or a quick Escape would be lost.
  useLayoutEffect(() => {
    if (!setup.visible) return;
    const node = setup.panel.current;
    if (!node) return;
    node.addEventListener("keydown", escape);
    return () => node.removeEventListener("keydown", escape);
  }, [setup.visible, setup.panel]);
  if (!setup.visible) return null;
  return (
    <section className="taste-setup" ref={setup.panel} tabIndex={-1} aria-label={say.settings}>
      {bring && (
        <div className="setup-steam">
          <SteamButton onClick={bring} />
          <small>{savesPlayed}</small>
        </div>
      )}
      <div className="setup-choice">
        <b>{say.language}</b>
        <div className="setup-languages">
          {LANGUAGES.map((language) => <LanguageLink key={language} language={language} />)}
        </div>
      </div>
      <div className="setup-choice filters">
        <label htmlFor="setup-platform">{say.where}</label>
        <Platforms id="setup-platform" platforms={platforms} chosen={setup.chosen} choose={setup.choose} />
      </div>
      <button type="button" className="setup-done" onClick={setup.close} data-stop="">
        {setup.first && !setup.chosen.length ? say.skipSetup : say.done} <span aria-hidden="true">→</span>
      </button>
    </section>
  );
}

export function SetupButton({ setup, steam }: { setup: SetupState; steam: boolean }) {
  if (setup.busy || setup.visible) return null;
  const name = steam ? say.steamSettings : say.settings;
  return (
    <button type="button" className="setup-open" ref={setup.button} onClick={setup.open} title={name} aria-label={name} data-stop="">
      {steam && <SteamIcon />}
      <svg className="sliders" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
        <circle cx="9" cy="7" r="3" />
        <circle cx="15" cy="17" r="3" />
      </svg>
      <span>{name}</span>
    </button>
  );
}
