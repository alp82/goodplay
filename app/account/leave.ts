import { forgetAnswers } from "../taste/ask.ts";
import { leaveTable } from "../taste/left-table.ts";
import { ownList } from "../taste/store.ts";
import { forgetInvited } from "./invited.ts";
import { sync } from "./keep.ts";
import { forgetWay } from "./last-way.ts";

export type Leaving = "out" | "delete";

/**
 * Signs somebody out here, or deletes their account. Either way nothing of
 * theirs stays in this browser, because the next person at it may be somebody
 * else. What the account doesn't know yet has to reach it first. `account` is
 * the one that they see: in another tab they may have signed in to another.
 * Gives what went wrong, or null.
 */
export async function leaveHere(how: Leaving, account: string): Promise<string | null> {
  if (how === "out" && !(await sync.now())) return "There’s no connection, and your last changes aren’t saved yet. Try again in a moment.";
  const { link } = ownList.state;
  if (link?.is === "in" && link.account !== account) return "Another account is signed in here now. Nothing was deleted.";
  try {
    const { ok, status } = await fetch("/account/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: how, account }), cache: "no-store" });
    if (status === 401) return "You’re signed out already. Sign in to delete your account.";
    if (status === 409) return "Another account is signed in here now. Nothing was deleted.";
    if (!ok) return "That didn’t work. Try it again.";
  } catch {
    return "There’s no connection. Try again in a moment.";
  }
  if (!ownList.current(link)) return null;
  ownList.leave(how);
  forgetAnswers();
  leaveTable(null);
  forgetInvited();
  if (how === "delete") forgetWay();
  return null;
}
