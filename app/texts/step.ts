import { both, inDigits } from "../../core/language.ts";

/** The note about the last step, which can come up on every page. */
/** The note about the last step. */
export const undo = both("Undo", "Rückgängig");
export const signIn = both("Sign in", "Anmelden");
export const goneLater = both("Gone when you close this page", "Weg, sobald du diese Seite schließt");
export const takenBack = both("Taken back", "Zurückgenommen");
export const steamNotJoined = both("Your Steam games didn’t come along, but you can import them again.", "Deine Steam-Spiele sind nicht mitgekommen, aber du kannst sie neu importieren.");
export const nowInAccount = both((added: number) => (added === 1 ? "Your game is in your account now" : `Your ${inDigits(added)} games are in your account now`), (added) => (added === 1 ? "Dein Spiel ist jetzt in deinem Konto" : `Deine ${inDigits(added)} Spiele sind jetzt in deinem Konto`));
export const addedHere = both(
  (added: number) => (added > 0 ? `Added ${inDigits(added)} ${added === 1 ? "game" : "games"} from this browser` : "Added what you said in this browser"),
  (added) => (added > 0 ? `${inDigits(added)} ${added === 1 ? "Spiel" : "Spiele"} aus diesem Browser übernommen` : "Übernommen, was du in diesem Browser gesagt hast"),
);
export const accountDeleted = both("Your account is deleted, and everything in it.", "Dein Konto ist gelöscht, mit allem, was darin war.");
export const signedOut = both(
  (waits: boolean) => (waits ? "You’re signed out. Your last changes follow when you’re back." : "You’re signed out. Your games are in your account."),
  (waits) => (waits ? "Du bist abgemeldet. Deine letzten Änderungen folgen, wenn du wieder da bist." : "Du bist abgemeldet. Deine Spiele sind in deinem Konto."),
);
export const removedSteam = both("Removed Steam games", "Steam-Spiele entfernt");
export const steamChanged = both("Your Steam games have changed.", "Deine Steam-Spiele haben sich geändert.");
export const notRemoved = both("We couldn’t confirm the removal. Try again.", "Wir konnten nicht prüfen, ob sie entfernt sind. Versuch es noch mal.");
export const notSaved = both("Couldn’t save your Steam games.", "Deine Steam-Spiele ließen sich nicht speichern.");
