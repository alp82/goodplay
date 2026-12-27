import type { OutsideWay } from "../../core/accounts/ways.ts";

export const OUTSIDE_NAMES: Record<OutsideWay, string> = { google: "Google", steam: "Steam", discord: "Discord" };

export const games = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "game" : "games"}`;

/** What to say when somebody comes back from Google, Steam or Discord and isn't in. */
export const PROBLEMS = new Map(Object.entries({
  failed: (name: string) => `That didn’t work with ${name}. Try it again, or another way.`,
  full: () => "Too many Steam games to join these accounts. Both lists are unchanged.",
  taken: (name: string) => `That ${name} account already belongs to another GoodPlay account.`,
}));

export function inMinutes(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? "in a minute" : `in ${minutes} minutes`;
}

/** For somebody who can go on only later. When the site can't send any more mails, they have done nothing wrong. */
export const toWait = ({ wait, isFull }: { wait: number; isFull?: boolean }) =>
  isFull ? `Too many mails are going out right now. Try again ${inMinutes(wait)}.` : `That was a lot of tries. Go on ${inMinutes(wait)}.`;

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
