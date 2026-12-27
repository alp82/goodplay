import { both } from "../../core/language.ts";

const MONTHS = both({}, {
  January: "Januar", February: "Februar", March: "März", April: "April", May: "Mai", June: "Juni", July: "Juli", August: "August", September: "September", October: "Oktober", November: "November", December: "Dezember",
}) as Record<string, string>;

/** IGDB writes when a game came out in English: "25 February 2022", "December 2026", "Q3 2027", "To be announced". */
export const saidDate = both(
  (label: string) => label,
  (label) => (label === "To be announced" ? "Termin offen" : label.replace(/^(\d+) (?=\p{L})/u, "$1. ").replace(/^Q([1-4]) /, "$1. Quartal ").replace(/\p{L}{3,}/u, (word) => MONTHS[word] ?? word)),
);
