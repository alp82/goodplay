import { ownList } from "../taste/store.ts";
import { forgetInvited } from "./invited.ts";
import { syncNow } from "./keep.ts";
import { forgetWay } from "./last-way.ts";
import * as say from "../texts/account.tsx";
import { ROOT } from "../../core/language.ts";

export type Leaving = "out" | "delete";

/**
 * Signs somebody out here, or deletes their account. Either way nothing of
 * theirs stays in this browser, because the next person at it may be somebody
 * else. What the account doesn't know yet has to reach it first. `account` is
 * the one that they see: in another tab they may have signed in to another.
 * Gives what went wrong, or null.
 */
export async function leaveHere(how: Leaving, account: string): Promise<string | null> {
  if (how === "out" && !(await syncNow())) {
    try {
      return (await import("../lists/unsaved.ts")).unsaved(account) ?? say.leaving.unsaved;
    } catch {
      return say.leaving.unsaved;
    }
  }
  const { link } = ownList.state;
  if (link?.is === "in" && link.account !== account) return say.leaving.another;
  try {
    const { ok, status } = await fetch(`${ROOT}/account/leave`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: how, account }), cache: "no-store" });
    if (status === 401) return say.leaving.already;
    if (status === 409) return say.leaving.another;
    if (!ok) return say.failed;
  } catch {
    return say.leaving.offline;
  }
  await ownList.turn(() => {
    if (ownList.current(link)) ownList.leave(how);
  });
  forgetInvited();
  if (how === "delete") forgetWay();
  return null;
}
