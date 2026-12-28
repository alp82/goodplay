import { type ReactNode, use, useState } from "react";
import { useLocation, useRouteLoaderData } from "react-router";
import { LANGUAGE, LANGUAGES, pathIn } from "../../core/language.ts";
import type { loader } from "../root";
import { Nonce } from "../policy.ts";

/** Whether somebody has said which language they want. Then nobody asks them again. */
const KEY = "goodplay.language";
/** Each in its own language, so everybody finds theirs. */
const NAMES = { en: "English", de: "Deutsch" };

const note = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // It wasn't shown either.
  }
};
/** Runs before the page is shown, so that nothing jumps. Without a storage the offer would come every time, so then it stays away. */
const SHOWS = `try{if(!localStorage.getItem("${KEY}"))document.currentScript.parentElement.hidden=false}catch{}`;

/** Another build serves the other language, so this is a plain link. It leads to the same page. */
function ToOther({ children, language, className }: { children: ReactNode; language: keyof typeof NAMES; className?: string }) {
  const { pathname, search } = useLocation();
  return <a href={pathIn(language, pathname + search)} hrefLang={language} lang={language} className={className} onClick={note}>{children}</a>;
}

/** Only the other language, for the small row where there is no room for both. */
export function OtherLanguage() {
  const other = LANGUAGE === "de" ? "en" : "de";
  return <ToOther language={other}>{NAMES[other]}</ToOther>;
}

/** "Deutsch / English" in the footer. */
export function LanguageSwitch() {
  return (
    <p className="end-languages">
      {LANGUAGES.toReversed().map((language) => language === LANGUAGE
        ? <span key={language} aria-current="true">{NAMES[language]}</span>
        : <ToOther key={language} language={language}>{NAMES[language]}</ToOther>)}
    </p>
  );
}

/** One quiet line for whoever comes with a German browser. A yes and a no both make it go away for good. */
export function LanguageOffer() {
  const offer = useRouteLoaderData<typeof loader>("root")?.offer;
  const nonce = use(Nonce);
  const [isGone, setGone] = useState(false);
  if (!offer || isGone) return null;
  return (
    <aside className="language-offer" lang="de" hidden suppressHydrationWarning>
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SHOWS }} />
      {offer.says}
      <ToOther language="de">{offer.yes}</ToOther>
      <button type="button" onClick={() => { note(); setGone(true); }}>{offer.no}</button>
    </aside>
  );
}
