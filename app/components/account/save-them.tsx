import { useEffect, useState } from "react";
import { Link, useLocation, useRouteLoaderData } from "react-router";
import { noteInvited, wasInvited } from "../../account/invited.ts";
import { useSignedIn } from "../../account/keep.ts";
import { games } from "../../account/words.ts";
import type { loader } from "../../root";
import type { TasteForm } from "../../../core/taste/verdicts.ts";
import { gameCount } from "../../taste/imported.ts";
import { useTaste } from "../../taste/store.ts";
import * as say from "../../texts/taste.tsx";

/** So many games are a list that somebody would hate to lose, and so many are enough to say it once. */
const [A_LIST, WORTH_A_LINE] = [10, 5];

/**
 * Tells somebody without an account that their games could be gone one day.
 * It is a part of the page and lies over nothing.
 */
export function SaveThem({ least = A_LIST, quiet = false, shown }: { shown?: TasteForm; least?: number; quiet?: boolean }) {
  const page = useRouteLoaderData<typeof loader>("root");
  const list = useTaste();
  const count = gameCount(shown ? { ...list, form: shown } : list);
  const { pathname, search } = useLocation();
  const signedIn = useSignedIn(page);
  if (!page?.hasAccounts || signedIn || count < least) return null;
  return (
    <aside className="save-them" aria-label={say.saveGames} data-quiet={quiet || undefined}>
      <p>
        {say.onlyHere(<b>{games(count)}</b>)}
      </p>
      <Link to={`/sign-up?${new URLSearchParams({ to: `${pathname}${search}` })}`} className={quiet ? undefined : "button"} data-stop="">
        {say.saveThem}
      </Link>
    </aside>
  );
}

/** The same as a line, when somebody's own wall hangs for the first time. After this visit it never comes back. */
export function SaveThemOnce() {
  const list = useTaste();
  const [isFirst] = useState(() => !wasInvited());
  const isTime = isFirst && gameCount(list) >= WORTH_A_LINE;
  useEffect(() => {
    if (isTime) noteInvited();
  }, [isTime]);
  return isTime && <SaveThem least={WORTH_A_LINE} quiet />;
}
