import { both } from "../../core/language.ts";

export const refusal = both(
  {
    limit: "Publication limit reached. Retry in an hour or choose Only for me.",
    linked: "Trim to 1,000 games or turn the link off.",
    size: "Over 1 MB. Split the list or shorten the notes.",
    count: "999 lists maximum, including lists deleted within 90 days.",
    space: "Over 8 MB in total. Free some space and retry.",
    missing: "A game is missing from the catalog. Remove it and try again.",
    invalid: "Check the games, title and notes before trying again.",
    here: "Changes saved only in this browser",
    leave: "Before signing out, fix or export and remove it in My lists.",
  },
  {
    limit: "Zu viele Veröffentlichungen. Versuche es in einer Stunde erneut oder wähle „Nur für mich“.",
    linked: "Behalte höchstens 1.000 Spiele oder schalte den Link ab, um mehr zu speichern.",
    size: "Über 1 MB. Teile die Liste auf oder kürze die Notizen.",
    count: "Dein Konto fasst 999 Listen. In den letzten 90 Tagen gelöschte Listen zählen mit.",
    space: "Deine Listen sind zusammen größer als 8 MB. Schaffe Platz und versuche es erneut.",
    missing: "Ein Spiel fehlt im Katalog. Entferne es und versuche es erneut.",
    invalid: "Prüfe Spiele, Titel und Notizen und versuche es erneut.",
    here: "Änderungen nur in diesem Browser gespeichert",
    leave: "Öffne vor dem Abmelden „Meine Listen“. Korrigiere die Liste oder exportiere und entferne sie.",
  },
);
