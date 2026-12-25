import { useEffect, useState } from "react";
import { Link, useLocation, useRouteLoaderData } from "react-router";
import { idsIn } from "../../../core/taste/verdicts.ts";
import { noteInvited, wasInvited } from "../../account/invited.ts";
import { useSignedIn } from "../../account/keep.ts";
import { games } from "../../account/words.ts";
import type { loader } from "../../root";
import { useTaste } from "../../taste/store.ts";

/** So many games are a list that somebody would hate to lose, and so many are enough to say it once. */
const [A_LIST, WORTH_A_LINE] = [10, 5];

/**
 * Tells somebody without an account that their games could be gone one day.
 * It is a part of the page and lies over nothing.
 */
export function SaveThem({ least = A_LIST, quiet = false }: { least?: number; quiet?: boolean }) {
  const page = useRouteLoaderData<typeof loader>("root");
  const { form } = useTaste();
  const { pathname, search } = useLocation();
  const signedIn = useSignedIn(page);
  const count = idsIn(form).size;
  if (!page?.hasAccounts || signedIn || count < least) return null;
  return (
    <aside className="save-them" aria-label="Save your games" data-quiet={quiet || undefined}>
      <p>
        Your <b>{games(count)}</b> are only in this browser.
      </p>
      <Link to={`/sign-up?${new URLSearchParams({ to: `${pathname}${search}` })}`} className={quiet ? undefined : "button"} data-stop="">
        Save them
      </Link>
    </aside>
  );
}

/** The same as a line, when somebody's own wall hangs for the first time. After this visit it never comes back. */
export function SaveThemOnce() {
  const { form } = useTaste();
  const [isFirst] = useState(() => !wasInvited());
  const isTime = isFirst && idsIn(form).size >= WORTH_A_LINE;
  useEffect(() => {
    if (isTime) noteInvited();
  }, [isTime]);
  return isTime && <SaveThem least={WORTH_A_LINE} quiet />;
}
