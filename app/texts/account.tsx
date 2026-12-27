import type { ReactNode } from "react";
import { both, inDigits } from "../../core/language.ts";

/** Where nobody can tell which way it was: "That didn’t work with that". */
export const thatWay = both("that", "diesem Anbieter");
export const failed = both("That didn’t work. Try it again.", "Das hat nicht geklappt. Versuch es noch mal.");

export const leaving = both({
  unsaved: "There’s no connection, and your last changes aren’t saved yet. Try again in a moment.",
  another: "Another account is signed in here now. Nothing was deleted.",
  already: "You’re signed out already. Sign in to delete your account.",
  offline: "There’s no connection. Try again in a moment.",
}, {
  unsaved: "Du bist offline, und deine letzten Änderungen fehlen noch. Versuch es gleich noch mal.",
  another: "Hier ist inzwischen ein anderes Konto angemeldet. Es wurde nichts gelöscht.",
  already: "Du bist schon abgemeldet. Melde dich an, um dein Konto zu löschen.",
  offline: "Du bist offline. Versuch es gleich noch mal.",
});
export const email = both("Email", "E-Mail");
export const wrongEmail = both("Is that right? We can’t send mail there.", "Stimmt die Adresse? Dorthin können wir keine Mail schicken.");

export const checkMail = both("Check your mail", "Schau in deine Mails");
export const open = both((name: string) => `Open ${name}`, (name) => `${name} öffnen`);

export const yourAccount = both("Your account", "Dein Konto");
export const saved = both((games: ReactNode) => <>{games} saved</>, (games) => <>{games} gespeichert</>);
export const noneSaved = both("No games saved yet.", "Noch keine Spiele gespeichert.");
export const rateFew = both("Rate a few", "Bewerte ein paar");
export const waysIn = both("Ways to sign in", "So meldest du dich an");
export const apps = both("Connected apps", "Verbundene Apps");
export const withAi = both("Bring your games over with AI", "Bring deine Spiele per KI mit");
export const mayRead = both("Read", "Lesen");
export const mayChange = both("Change", "Ändern");
export const and = both(" and ", " und ");
export const disconnect = both("Disconnect", "Trennen");
export const linkByMail = both("Link by mail", "Link per Mail");
export const yourAddress = both("Your address", "Deine Adresse");
export const notAdded = both("Not added", "Nicht hinterlegt");
export const sendLink = both("Send a link", "Link schicken");
export const add = both("Add", "Hinzufügen");
export const isSet = both("Set", "Festgelegt");
export const none = both("None", "Keins");
export const change = both("Change", "Ändern");
export const chooseOne = both("Choose one", "Eins wählen");
export const connected = both("Connected", "Verbunden");
export const connectedOnly = both("Connected, and your only way in", "Verbunden, und dein einziger Weg hinein");
export const notConnected = both("Not connected", "Nicht verbunden");
export const remove = both("Remove", "Entfernen");
export const connect = both("Connect", "Verbinden");
export const doWith = both((name: string, isConnected: boolean) => `${isConnected ? "Remove" : "Connect"} ${name}`, (name, isConnected) => `${name} ${isConnected ? "entfernen" : "verbinden"}`);
export const onItsWay = both((address: string) => `The link is on its way to ${address}.`, (address) => `Der Link ist unterwegs zu ${address}.`);
export const onlyWay = both("It’s your only way in.", "Das ist dein einziger Weg hinein.");
export const deleteYours = both("Delete your account?", "Dein Konto löschen?");
export const deleteForGood = both((games: string | null) => `Delete your account${games === null ? "" : ` and your ${games}`} for good?`, (games) => `Dein Konto${games === null ? "" : ` und deine ${games}`} endgültig löschen?`);
export const deleteAll = both("Delete it all", "Alles löschen");
export const keep = both("Keep it", "Behalten");
export const signOut = both("Sign out", "Abmelden");
export const signOutOthers = both(
  (others: number, joined: number) => `Sign out ${joined > 0 ? (others > 0 ? "other devices and apps" : "all apps") : others === 1 ? "the other device" : `${inDigits(others)} other devices`}`,
  (others, joined) => `${joined > 0 ? (others > 0 ? "Andere Geräte und Apps" : "Alle Apps") : others === 1 ? "Das andere Gerät" : `${inDigits(others)} andere Geräte`} abmelden`,
);
export const deleteAccount = both("Delete account", "Konto löschen");