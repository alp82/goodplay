import type { OutsideWay } from "../../core/accounts/ways.ts";
import * as say from "../texts/fields.ts";

export const OUTSIDE_NAMES: Record<OutsideWay, string> = { google: "Google", steam: "Steam", discord: "Discord" };

export { games } from "../texts/frame.tsx";

/** What to say when somebody comes back from Google, Steam or Discord and isn't in. */
export const PROBLEMS = new Map(Object.entries(say.problems));

export const inMinutes = (seconds: number): string => say.inMinutes(Math.ceil(seconds / 60));

/** For somebody who can go on only later. When the site can't send any more mails, they have done nothing wrong. */
export const toWait = ({ wait, isFull }: { wait: number; isFull?: boolean }) => (isFull ? say.tooManyMails : say.tooManyTries)(inMinutes(wait));

/** Where people with these addresses read their mail. */
const MAILBOXES = [
  { name: "Gmail", address: "https://mail.google.com/", at: /@(gmail|googlemail)\.com$/ },
  { name: "Outlook", address: "https://outlook.live.com/mail/", at: /@(outlook|hotmail|live|msn)\.[a-z.]+$/ },
  { name: "Yahoo Mail", address: "https://mail.yahoo.com/", at: /@(yahoo|ymail)\.[a-z.]+$/ },
  { name: "iCloud Mail", address: "https://www.icloud.com/mail", at: /@(icloud|me|mac)\.com$/ },
  { name: "Proton Mail", address: "https://mail.proton.me/", at: /@(proton\.me|protonmail\.com|pm\.me)$/ },
  { name: "GMX", address: "https://www.gmx.net/", at: /@gmx\.(net|de|at|ch)$/ },
  { name: "WEB.DE", address: "https://web.de/", at: /@web\.de$/ },
];
export const mailboxOf = (email: string) => MAILBOXES.find(({ at }) => at.test(email.trim().toLowerCase()));
