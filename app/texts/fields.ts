import { both } from "../../core/language.ts";

/** The fields of an account, and what can be wrong with them. */
export const problems = both({
  failed: (name: string) => `That didn’t work with ${name}. Try it again, or another way.`,
  full: () => "Too many Steam games to join these accounts. Both lists are unchanged.",
  taken: (name: string) => `That ${name} account already belongs to another GoodPlay account.`,
}, {
  failed: (name) => `Das hat mit ${name} nicht geklappt. Versuch es noch mal oder auf einem anderen Weg.`,
  full: () => "Zu viele Steam-Spiele, um diese Konten zu verbinden. Beide Listen sind unverändert.",
  taken: (name) => `Dieses Konto bei ${name} gehört schon zu einem anderen GoodPlay-Konto.`,
});
export const inMinutes = both((minutes: number) => (minutes <= 1 ? "in a minute" : `in ${minutes} minutes`), (minutes) => (minutes <= 1 ? "in einer Minute" : `in ${minutes} Minuten`));
export const tooManyMails = both((wait: string) => `Too many mails are going out right now. Try again ${wait}.`, (wait) => `Gerade gehen zu viele Mails raus. Versuch es ${wait} noch mal.`);
export const tooManyTries = both((wait: string) => `That was a lot of tries. Go on ${wait}.`, (wait) => `Das waren viele Versuche. Weiter geht’s ${wait}.`);
export const passwordOf = both((shortest: number) => `Password, ${shortest} characters or more`, (shortest) => `Passwort, mindestens ${shortest} Zeichen`);
export const password = both("Password", "Passwort");
export const showPassword = both("Show the password", "Passwort zeigen");
/** Signing in and up, and the page that a link in a mail opens. */
export const signIn = both("Sign in", "Anmelden");
export const choosePassword = both("Choose a password", "Passwort wählen");
