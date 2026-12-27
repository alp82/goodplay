import type { ReactNode } from "react";
import { both } from "../../core/language.ts";

/** Makes a part of a sentence bold. */
type Bold = (text: ReactNode) => ReactNode;
export const signUp = both("Sign up", "Konto anlegen");
export const saveYours = both((count: number, games: string) => `Save your ${count === 1 ? "game" : games}`, (count, games) => (count === 1 ? "Sichere dein Spiel" : `Sichere deine ${games}`));
export const everyDevice = both((isNew: boolean) => `${isNew ? "Sign up" : "Sign in"}, and you have them on every device.`, (isNew) => `${isNew ? "Leg ein Konto an" : "Melde dich an"}, und du hast sie auf jedem Gerät.`);
export const yourGames = both("Your games, on every device.", "Deine Spiele, auf jedem Gerät.");
export const or = both("or", "oder");
export const beenHere = both("Been here before?", "Schon mal hier gewesen?");
export const newHere = both("New here?", "Neu hier?");
export const continueWith = both((name: string) => `Continue with ${name}`, (name) => `Weiter mit ${name}`);
export const lastTime = both("Last time", "Letztes Mal");
export const tooShort = both((least: number) => `Use at least ${least} characters.`, (least) => `Nimm mindestens ${least} Zeichen.`);
export const wrongPair = both("Email and password don’t go together.", "E-Mail und Passwort passen nicht zusammen.");
export const linkInstead = both("Email me a link instead", "Lieber einen Link per Mail");
export const newPassword = both("New password", "Neues Passwort");
export const mailLink = both("Email me a link", "Link per Mail schicken");
export const byPassword = both("Use a password", "Mit Passwort");
export const sentLink = both((b: Bold, email: string) => <>We’ve sent a link to {b(email)}. Open it, and you’re in.</>, (b, email) => <>Wir haben einen Link an {b(email)} geschickt. Öffne ihn, und du bist drin.</>);
export const sendAnother = both((left: number) => (left > 0 ? `Send another in ${left} s` : "Send another"), (left) => (left > 0 ? `Neuer Link in ${left} s` : "Neuen Link schicken"));
export const otherAddress = both("Use another address", "Andere Adresse nehmen");