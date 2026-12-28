import { type MouseEvent, useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { type Language, LANGUAGE, LANGUAGES, pathIn } from "../../core/language.ts";
import { choiceCookie } from "../language-choice.ts";
import * as say from "../texts/frame.tsx";

/** Each in its own language, so everybody finds theirs. */
const NAMES: Record<Language, string> = { en: "English", de: "Deutsch" };

/**
 * The languages of the site, at the top of every page. Without a script the
 * browser opens it too, and the server notes what somebody chose
 * (`language-choice.ts`). Another build serves the other language, so these are
 * plain links to the same page.
 */
export function Languages() {
  const { pathname, search } = useLocation();
  const menu = useRef<HTMLDetailsElement>(null);
  const here = pathname + search;
  useEffect(() => {
    // Another page has come, and the menu was about the one before.
    if (here) menu.current?.removeAttribute("open");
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
  const choose = (event: MouseEvent, language: Language) => {
    document.cookie = choiceCookie(language, location.protocol === "https:");
    if (language !== LANGUAGE) return;
    // It is here already, and from now on it stays, whatever the browser likes best.
    event.preventDefault();
    if (menu.current) shut(menu.current);
  };
  const name = say.languageIs(NAMES[LANGUAGE]);
  return (
    <details className="languages" ref={menu}>
      <summary className="door" aria-label={name} title={name}>{LANGUAGE.toUpperCase()}</summary>
      <ul>
        {LANGUAGES.map((language) => (
          <li key={language}>
            <a href={pathIn(language, here)} hrefLang={language} lang={language} aria-current={language === LANGUAGE || undefined} onClick={(event) => choose(event, language)}>{NAMES[language]}</a>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The one who closes it goes on from there. */
function shut(details: HTMLDetailsElement): void {
  details.open = false;
  details.querySelector("summary")?.focus();
}
