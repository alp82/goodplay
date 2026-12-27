import { hasChanges } from "../../core/taste/changes.ts";
import { NO_STEAM } from "../../core/taste/imported.ts";
import { EMPTY_FORM } from "../../core/taste/verdicts.ts";
import { type BrowserSteam, isStuck } from "../taste/imported.ts";
import type { Link, OwnList } from "../taste/list.ts";

// The ways in which somebody's list goes from this browser. What the account hasn't confirmed waits for them.

/**
 * Another account is signed in here now than the one whose list this is. The
 * two must not mix. When it is the same person, because two accounts of
 * theirs have become one, what wasn't sent yet still counts.
 */
export function swap(list: OwnList) {
  list.depart(({ link, steam }) => ({
    next: {
      form: EMPTY_FORM, steam: leftBehind(steam, link),
      link: { is: "joining", visit: crypto.randomUUID(), left: link?.is === "in" ? { account: link.account, waiting: link.waiting } : null },
    },
  }));
}

/** The account doesn't know this browser any more. Without an account the list here was never part of one, so it stays. */
export function end(list: OwnList) {
  const { link } = list.state;
  if (link?.is === "joining") return list.receive((now) => (now.link?.is === "joining" ? { ...now, link: now.link.left && { is: "ended", ...now.link.left } } : undefined));
  if (link?.is !== "in") return;
  list.depart((now) => {
    const steam = leftBehind(now.steam, now.link);
    if (now.link?.is !== "in") return { next: now };
    return { next: { form: EMPTY_FORM, link: { ...now.link, is: "ended" }, steam }, says: { says: signedOut(hasChanges(now.link.waiting), steam), undone: true, goesOn: { to: "/sign-in", text: "Sign in" } } };
  });
}

/**
 * Somebody has signed out here, or deleted their account. The next person at
 * this computer finds nothing of theirs. A word said while signing out waits
 * for them, just as when their time was over.
 */
export function leave(list: OwnList, how: "out" | "delete") {
  list.depart(({ link, steam }) => {
    if (how === "delete") return { next: { form: EMPTY_FORM, link: null }, says: { says: "Your account is deleted, and everything in it.", undone: true } };
    const waits = link !== null && link.is !== "joining" && hasChanges(link.waiting);
    const left = leftBehind(steam, link);
    return { next: { form: EMPTY_FORM, link: waits ? { ...link, is: "ended" } : null, steam: left }, says: { says: signedOut(waits, left), undone: true } };
  });
}

/** The account has no word yet about some of what somebody said. */
export const isUnsent = ({ state: { link } }: OwnList) => link?.is === "joining" || (link?.is === "in" && hasChanges(link.waiting));

/** What the account refused goes there only when somebody tries it again. The rest follows by itself. */
function signedOut(waits: boolean, { left }: BrowserSteam) {
  const isRefused = left !== undefined && isStuck(left.change);
  const says = [
    ...(waits || (left && !isRefused) ? ["Your last changes follow when you’re back."] : []),
    ...(isRefused ? ["The Steam games that your account didn’t take wait here for 30 days."] : []),
  ];
  return ["You’re signed out.", ...(says.length > 0 ? says : ["Your games are in your account."])].join(" ");
}

/** The next person here sees nothing of it, and only the same account ever gets it. */
function leftBehind({ revision, change, left }: BrowserSteam = NO_STEAM, link: Link | null): BrowserSteam {
  const waits = link?.is === "in" ? change && { account: link.account, at: Date.now(), revision, change } : left;
  return { ...NO_STEAM, ...(waits && { left: waits }) };
}
