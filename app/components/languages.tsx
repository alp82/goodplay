import { type MouseEvent, useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { type Language, LANGUAGE, LANGUAGES, pathIn } from "../../core/language.ts";
import { choiceCookie } from "../language-choice.ts";
import { noteEvent } from "../insight.ts";
import * as say from "../texts/frame.tsx";

/** Each in its own language, so everybody finds theirs. */
export const NAMES: Record<Language, string> = { en: "English", de: "Deutsch" };

/**
 * The languages of the site, at the top of every page, each with the flag that the styles draw. Without a script the
 * browser opens it too, and the server notes what somebody chose
 * (`language-choice.ts`). Another build serves the other language, so these are
 * plain links to the same page.
 */
export function Languages() {
  const menu = useHeaderMenu();
  return (
    <details className="drop languages" ref={menu}>
      <summary aria-label={say.languageIs(NAMES[LANGUAGE])} />
      <ul>
        {LANGUAGES.map((language) => (
          <li key={language}>
            <LanguageLink language={language} onHere={() => { if (menu.current) shut(menu.current); }} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The menu and Games for you keep the same choice, including the query on the way to another build. */
export function LanguageLink({ language, onHere }: { language: Language; onHere?: () => void }) {
  const { pathname, search } = useLocation();
  const choose = (event: MouseEvent) => {
    document.cookie = choiceCookie(language, location.protocol === "https:");
    if (language === LANGUAGE) {
      event.preventDefault();
      onHere?.();
    } else noteEvent("language_switched", { from: LANGUAGE, to: language });
  };
  return <a href={pathIn(language, pathname + search)} hrefLang={language} lang={language} aria-current={language === LANGUAGE || undefined} onClick={choose}>{NAMES[language]}</a>;
}

/** The one who closes it goes on from there. */
function shut(details: HTMLDetailsElement): void {
  details.open = false;
  details.querySelector("summary")?.focus();
}

export function useHeaderMenu() {
  const here = useLocation();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Another page has come, and the menu was about the one before.
    if (here.key) menu.current?.removeAttribute("open");
  }, [here]);
  useEffect(() => {
    const details = menu.current;
    if (!details) return;
    const goes = ({ target }: Event) => {
      if (!details.contains(target as Node)) details.open = false;
    };
    const leaves = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !details.open) return;
      // A planet would go out of a word.
      event.stopPropagation();
      shut(details);
    };
    addEventListener("pointerdown", goes);
    addEventListener("focusin", goes);
    details.addEventListener("keydown", leaves);
    return () => {
      removeEventListener("pointerdown", goes);
      removeEventListener("focusin", goes);
      details.removeEventListener("keydown", leaves);
    };
  }, []);
  return menu;
}
