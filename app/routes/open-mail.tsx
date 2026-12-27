import { SteamOverflow } from "../../core/taste/imported.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { data, Link, redirect, useFetcher, useRouteLoaderData } from "react-router";
import { LONGEST_PASSWORD, type Opened, SHORTEST_PASSWORD } from "../../core/accounts/index.ts";
import { logFailure } from "../../core/log.ts";
import { accountsFor, callerOf, isFromHere, own } from "../account/accounts.server";
import { withBody } from "../body.ts";
import { coversFor } from "../account/covers.server.ts";
import { useSignedIn } from "../account/keep.ts";
import { noteWay } from "../account/last-way.ts";
import { inMinutes } from "../account/words.ts";
import { PasswordField } from "../components/account/field";
import { OwnShelf } from "../components/account/shelf";
import { Mark } from "../components/icons";
import { PageHead } from "../components/page-head";
import type { loader as rootLoader } from "../root";
import { useTaste } from "../taste/store.ts";
import type { Route } from "./+types/open-mail";
import "../account.css";

/**
 * Where the links in our mails lead. The token stands after the "#", which a
 * browser never sends. So no log has it, and a mail program that looks at the
 * link ahead of its reader uses nothing up. Only this page reads it.
 */
export async function loader({ request }: Route.LoaderArgs) {
  if (!accountsFor(request)) throw data(null, { status: 404 });
  return { covers: await coversFor(), shortest: SHORTEST_PASSWORD, longest: LONGEST_PASSWORD };
}

/** What is here is about one person, or about a link that only they have. */
export const headers = () => ({ "cache-control": "no-store" });

type Answer = Exclude<Opened, { is: "in" }> | { is: "failed" } | { is: "full" };

export async function action({ request }: Route.ActionArgs): Promise<Answer | Response> {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) throw data(null, { status: 403 });
  try {
    const form = await withBody(request).formData();
    const password = form.get("password");
    const opened = await accounts.open(callerOf(request), { token: String(form.get("token") ?? ""), sure: form.has("sure"), ...(typeof password === "string" && { password }) });
    if (opened.is === "in") return redirect(opened.to, { headers: own(opened.headers) });
    // The library's answer has more in it than the page needs.
    const { is, what, email, wait } = opened as { is: Answer["is"]; what?: string; email?: string; wait?: number };
    return { is, what, email, wait } as Answer;
  } catch (error) {
    if (error instanceof SteamOverflow) return { is: "full" };
    logFailure("Opening a link", error);
    return { is: "failed" } satisfies Answer;
  }
}

/** Another address in the bar is still the same page. */
export const shouldRevalidate = () => false;

export default function OpenMail({ loaderData, actionData }: Route.ComponentProps) {
  const { data: later, state, submit } = useFetcher<Answer>();
  const answer = later ?? (actionData as Answer | undefined);
  const [token, setToken] = useState<string | null>(null);
  const taste = useTaste();
  const hasAsked = useRef(false);

  const open = useCallback((form: FormData) => void submit(form, { method: "post", action: "/sign-in/mail" }), [submit]);
  useEffect(() => {
    if (hasAsked.current) return;
    hasAsked.current = true;
    const found = location.hash.slice(1);
    // It has no business in the history of the browser.
    history.replaceState(history.state, "", location.pathname);
    setToken(found);
    const form = new FormData();
    form.set("token", found);
    open(form);
  }, [open]);

  const isBusy = state !== "idle" || !answer;
  return (
    <main id="content" className={answer ? "sign-page" : "sign-page sign-alone"}>
      <PageHead title="Signing in" path={null} />
      <meta name="robots" content="noindex" />
      <meta name="referrer" content="no-referrer" />
      {/* In the browser that asked for the link this page is gone at once, so nothing begins to hang before the answer. */}
      {answer && <OwnShelf steam={taste.steam} form={taste.form} others={loaderData.covers} />}
      <div className="sign-desk" aria-busy={isBusy}>
        {!answer ? (
          <p className="sign-opening" data-loading="">
            <Mark />
            <span className="visually-hidden">Signing you in</span>
          </p>
        ) : answer.is === "ask" ? (
          <form
            method="post"
            className="sign-mail"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              form.set("token", token ?? "");
              form.set("sure", "");
              noteWay("mail");
              open(form);
            }}
          >
            <h1>{answer.what === "password" ? "Choose a password" : "Sign in"}</h1>
            <p className="sign-why">
              For <b>{answer.email}</b>
            </p>
            {answer.what === "password" && (
              <>
                {/* For the program that keeps the passwords. */}
                <input type="email" name="username" autoComplete="username" value={answer.email} readOnly hidden />
                <PasswordField isNew shortest={loaderData.shortest} longest={loaderData.longest} hasFocus />
              </>
            )}
            <button type="submit" className="button" data-doing={isBusy || undefined}>
              {answer.what === "password" ? "Save and sign in" : "Sign in"}
            </button>
          </form>
        ) : (
          <Refused answer={answer} />
        )}
      </div>
    </main>
  );
}

function Refused({ answer }: { answer: Exclude<Answer, { is: "ask" }> }) {
  const signedIn = useSignedIn(useRouteLoaderData<typeof rootLoader>("root"));
  const [head, text, to, button] = {
    gone: signedIn
      ? ["This link is used up", "You’re signed in already.", "/for-you", "To your games"]
      : ["This link is used up", "Each one works once, and for half an hour.", "/sign-in", "Get a new one"],
    elsewhere: ["Sign in first", "Then open the link again, and the address is yours.", "/sign-in", "Sign in"],
    full: ["Too many Steam games", "Your accounts are still separate.", "/account", "Back to your account"],
    taken: ["That address is taken", "It already has a GoodPlay account of its own.", "/account", "Back to your account"],
    wait: ["That was a lot of tries", answer.is === "wait" ? `Open the link again ${inMinutes(answer.wait)}.` : "", "/", "To the games"],
    failed: ["That didn’t work", "Open the link from your mail again.", "/sign-in", "Sign in"],
  }[answer.is] as [string, string, string, string];
  return (
    <>
      <h1>{head}</h1>
      <p className="sign-why">{text}</p>
      <Link to={to} className="button">
        {button}
      </Link>
    </>
  );
}
