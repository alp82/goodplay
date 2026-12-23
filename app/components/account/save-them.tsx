import { Link, useLocation, useRouteLoaderData } from "react-router";
import { useSignedIn } from "../../account/keep.ts";
import { games } from "../../account/words.ts";
import type { loader } from "../../root";
import { useIsHere, useTaste } from "../../taste/store.ts";

/** From so many games on it would hurt to lose them. */
const WORTH_SAVING = 5;

/**
 * Says to somebody without an account that their list could be gone one day,
 * once it is long enough to be missed. It stands on the page and never over it.
 */
export function SaveThem() {
  const page = useRouteLoaderData<typeof loader>("root");
  const { form } = useTaste();
  const { pathname, search } = useLocation();
  const signedIn = useSignedIn(page);
  const count = form.games.length;
  if (!useIsHere() || !page?.hasAccounts || signedIn || count < WORTH_SAVING) return null;
  return (
    <aside className="save-them" aria-label="Save your games">
      <p>
        Your <b>{games(count)}</b> are only in this browser.
      </p>
      <Link to={`/sign-up?${new URLSearchParams({ to: `${pathname}${search}` })}`} className="button" data-stop="">
        Save them
      </Link>
    </aside>
  );
}
