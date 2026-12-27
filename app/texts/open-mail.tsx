import type { ReactNode } from "react";
import { both } from "../../core/language.ts";

/** Makes a part of a sentence bold. */
type Bold = (text: ReactNode) => ReactNode;

/** The page that a link in a mail opens. */
/** The page that a link from a mail opens. */
export const signingIn = both("Signing in", "Anmeldung");
export const signingYouIn = both("Signing you in", "Du wirst angemeldet");
export const forWhom = both((b: Bold, email: string) => <>For {b(email)}</>, (b, email) => <>Für {b(email)}</>);
export const saveAndSignIn = both("Save and sign in", "Speichern und anmelden");
export const refused = both({
  goneButIn: ["This link is used up", "You’re signed in already.", "To your games"],
  gone: ["This link is used up", "Each one works once, and for half an hour.", "Get a new one"],
  elsewhere: ["Sign in first", "Then open the link again, and the address is yours.", "Sign in"],
  full: ["Too many Steam games", "Your accounts are still separate.", "Back to your account"],
  taken: ["That address is taken", "It already has a GoodPlay account of its own.", "Back to your account"],
  wait: ["That was a lot of tries", "", "To the games"],
  failed: ["That didn’t work", "Open the link from your mail again.", "Sign in"],
}, {
  goneButIn: ["Dieser Link ist verbraucht", "Du bist schon angemeldet.", "Zu deinen Spielen"],
  gone: ["Dieser Link ist verbraucht", "Jeder geht nur einmal, und nur eine halbe Stunde lang.", "Neuen Link holen"],
  elsewhere: ["Melde dich erst an", "Öffne dann den Link noch mal, und die Adresse gehört dir.", "Anmelden"],
  full: ["Zu viele Steam-Spiele", "Deine Konten sind weiter getrennt.", "Zurück zu deinem Konto"],
  taken: ["Diese Adresse ist vergeben", "Sie hat schon ein eigenes GoodPlay-Konto.", "Zurück zu deinem Konto"],
  wait: ["Das waren viele Versuche", "", "Zu den Spielen"],
  failed: ["Das hat nicht geklappt", "Öffne den Link aus deiner Mail noch mal.", "Anmelden"],
});
export const openAgain = both((wait: string) => `Open the link again ${wait}.`, (wait) => `Öffne den Link ${wait} noch mal.`);
