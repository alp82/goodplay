import type { ReactNode } from "react";
import { both } from "../../core/language.ts";

/** Apps that somebody lets into their account. */
/** Programs of other makers. */
export const appTitles = both({ guide: "GoodPlay with AI", connect: "Connect an app" }, { guide: "GoodPlay mit KI", connect: "App verbinden" });
export const requestEnded = both("This request has ended", "Diese Anfrage ist abgelaufen");
export const startAgain = both("Start again in your app.", "Fang in deiner App noch mal an.");
export const bringGames = both("Bring your games to GoodPlay", "Bring deine Spiele zu GoodPlay");
export const sendList = both("Send Claude or ChatGPT your list, screenshot or export.", "Schick Claude oder ChatGPT deine Liste, einen Screenshot oder einen Export.");
export const addServer = both("Add GoodPlay as an MCP server in your app", "Füg GoodPlay in deiner App als MCP-Server hinzu");
export const copy = both("Copy", "Kopieren");
export const copied = both("Copied", "Kopiert");
export const thenChoose = both("Sign in and choose what the app may do.", "Melde dich an und wähl, was die App darf.");
export const example = both("“Save these games to GoodPlay. Ask me about any you’re unsure of.”", "„Speicher diese Spiele bei GoodPlay. Frag mich, wo du unsicher bist.“");
export const manageApps = both("Manage connected apps", "Verbundene Apps verwalten");
export const connectThis = both("Connect this app?", "Diese App verbinden?");
export const asks = both((name: ReactNode) => <>{name} asks for access to your games.</>, (name) => <>{name} möchte auf deine Spiele zugreifen.</>);
export const anyoneCan = both((destination: ReactNode) => <>Anyone can use that name. Only continue if you trust {destination}.</>, (destination) => <>Den Namen kann jeder benutzen. Mach nur weiter, wenn du {destination} vertraust.</>);
export const readMine = both("Read my list, opinions and progress", "Meine Liste, Meinungen und Spielstände lesen");
export const changeMine = both("Save or change my opinions and progress, and undo those saves", "Meine Meinungen und Spielstände speichern, ändern und das wieder rückgängig machen");
export const disconnectAnytime = both("Disconnect anytime in your account.", "In deinem Konto kannst du das jederzeit trennen.");
export const allow = both("Allow access", "Zugriff erlauben");
export const cancel = both("Cancel", "Abbrechen");
