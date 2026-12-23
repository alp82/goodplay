import { Fragment, useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useLocation, useNavigate, useNavigation, useSearchParams, useSubmit } from "react-router";
import { isPassword } from "../../core/accounts/accounts.ts";
import { LONGEST_PASSWORD, SHORTEST_PASSWORD } from "../../core/accounts/auth.ts";
import { OUTSIDE_WAYS, type OutsideWay } from "../../core/accounts/ways.ts";
import { firstTable } from "../taste/answers.server.ts";
import { accountsFor, callerOf, hasSession, isFromHere, own, report } from "../account/accounts.server";
import { useSignedIn } from "../account/keep.ts";
import { pathWithin } from "../account/path.ts";
import { lastWay, noteWay } from "../account/last-way.ts";
import { games, inMinutes, mailboxOf, OUTSIDE_NAMES, PROBLEMS } from "../account/words.ts";
import { Field, PasswordField } from "../components/account/field";
import { Logo } from "../components/account/logos";
import { OwnShelf, SHELF } from "../components/account/shelf";
import { Icon } from "../components/icons";
import { sql } from "../database.server";
import { useIsHere, useTaste } from "../taste/store.ts";
import type { Route } from "./+types/sign-in";
import "../account.css";

/** One page for both, because Google, Steam, Discord and a link by mail don't care whether somebody is new. Only a password does. */
export async function loader({ request }: Route.LoaderArgs) {
  const accounts = accountsFor(request);
  if (!accounts) throw data(null, { status: 404 });
  const url = new URL(request.url);
  if (hasSession(request)) {
    const { somebody } = await accounts.who(callerOf(request));
    if (somebody) return redirect(pathWithin(url.searchParams.get("to")), { headers: own() });
  }
  const covers = (await firstTable(sql, SHELF)).map(({ id, name, coverImageId }) => ({ id, name, coverImageId }));
  return data({ ways: accounts.ways, covers, shortest: SHORTEST_PASSWORD, longest: LONGEST_PASSWORD });
}

/** What is here is about one person, or about a link that only they have. */
export const headers = () => ({ "cache-control": "no-store" });

type Answer =
  | { is: "sent"; email: string; what: "enter" | "password" }
  | { is: "wait"; wait: number }
  | { is: "no"; why: "email" | "password" | "short"; email: string }
  | { is: "failed" };

export async function action({ request, url }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) throw data(null, { status: 403 });
  const answer = (body: Answer, cookies?: Headers) => data(body, { headers: cookies });
  try {
    const [form, caller] = [await request.formData(), callerOf(request)];
    const text = (name: string) => String(form.get(name) ?? "");
    const [to, wish, email, password] = [pathWithin(url.searchParams.get("to")), text("do"), text("email").trim(), text("password")];
    const way = OUTSIDE_WAYS.find((one) => one === wish);
    if (way) {
      if (!accounts.ways.outside.includes(way)) return answer({ is: "failed" });
      const left = await accounts.leaveFor(way, caller, { to, connect: false });
      return left.is === "wait" ? answer(left) : redirect(left.address, { headers: own(left.headers) });
    }
    // The address of the page. The request's own one ends in ".data" when a script asks.
    const isNew = url.pathname === "/sign-up";
    if (wish === "password") {
      if (isNew && !isPassword(password)) return answer({ is: "no", why: "short", email });
      // Somebody who is new may turn out not to be, and then the password that they remember is enough.
      const entered = await accounts.enterWithPassword(caller, { email, password, to });
      if (entered.is === "in") return redirect(entered.to, { headers: own(entered.headers) });
      if (entered.is === "wait") return answer(entered);
      if (!isNew) return answer({ is: "no", why: "password", email });
    }
    const what = wish === "forgot" ? "password" : "enter";
    const sent = await accounts.askForLink(caller, { what, email, to, ...(isNew && wish === "password" && { password }) });
    if (sent.is === "wait") return answer(sent);
    return sent.is === "no" ? answer({ is: "no", why: "email", email }) : answer({ is: "sent", email, what }, sent.headers);
  } catch (error) {
    report("Signing in", error);
    return answer({ is: "failed" });
  }
}

export default function SignIn({ loaderData, actionData, matches }: Route.ComponentProps) {
  const isNew = useLocation().pathname === "/sign-up";
  const [params] = useSearchParams();
  const isHere = useIsHere();
  const { form } = useTaste();
  const count = isHere ? form.games.length : 0;
  const answer = actionData as Answer | undefined;
  const to = pathWithin(params.get("to"));
  /** What somebody typed stays on this page only, for "Send another". */
  const [password, setPassword] = useState<string | null>(null);

  // A link that was opened in another tab signs this one in as well.
  const signedIn = useSignedIn(matches[0].loaderData as { signedIn: boolean } | undefined);
  const navigate = useNavigate();
  useEffect(() => {
    if (signedIn) void navigate(to, { replace: true });
  }, [signedIn, to, navigate]);

  return (
    <main id="content" className="sign">
      <title>{isNew ? "Sign up - Goodplay" : "Sign in - Goodplay"}</title>
      <meta name="robots" content="noindex" />
      <OwnShelf form={form} others={loaderData.covers} />
      <div className="sign-desk">
        {answer?.is === "sent" ? (
          <CheckMail email={answer.email} again={answer.what === "password" ? { do: "forgot" } : isNew && password ? { do: "password", password } : { do: "link" }} />
        ) : (
          <>
            <h1>{count > 0 ? `Save your ${count === 1 ? "game" : games(count)}` : isNew ? "Sign up" : "Sign in"}</h1>
            <p className="sign-why">{count > 0 ? `${isNew ? "Sign up" : "Sign in"}, and you have them on every device.` : "Your games, on every device."}</p>
            <Ways {...loaderData} isNew={isNew} answer={answer} onPassword={setPassword} />
          </>
        )}
      </div>
    </main>
  );
}

interface WaysProps {
  ways: { outside: OutsideWay[]; mail: boolean };
  shortest: number;
  longest: number;
  isNew: boolean;
  answer: Exclude<Answer, { is: "sent" }> | undefined;
  /** Somebody sends the form with this password, or without one. */
  onPassword: (password: string | null) => void;
}

function Ways({ ways, shortest, longest, isNew, answer, onPassword }: WaysProps) {
  const [params] = useSearchParams();
  const { formData, state } = useNavigation();
  const doing = state === "idle" ? null : (formData?.get("do") ?? null);
  const last = lastWay();
  const isHere = useIsHere();
  const [withPassword, setWithPassword] = useState(false);
  const isWrong = answer?.is === "no" ? answer : null;
  // The page may have come back without any script, and what was wrong must still be there to correct.
  // "It wasn't me" in the mail about a changed password leads here, to a new one.
  const showsPassword = withPassword || params.has("forgot") || isWrong?.why === "password" || isWrong?.why === "short";
  const query = params.toString() ? `?${params}` : "";
  const problem = PROBLEMS[params.get("problem") as keyof typeof PROBLEMS];
  const way = OUTSIDE_WAYS.find((one) => one === params.get("way"));

  return (
    <>
      {problem && !answer && (
        <p className="sign-problem" role="alert">
          {problem(way ? OUTSIDE_NAMES[way] : "that")}
        </p>
      )}
      {answer?.is === "wait" && (
        <p className="sign-problem" role="alert">
          That was a lot of tries. Go on {inMinutes(answer.wait)}.
        </p>
      )}
      {answer?.is === "failed" && (
        <p className="sign-problem" role="alert">
          That didn’t work. Try it again.
        </p>
      )}
      {ways.outside.length > 0 && (
        <Form method="post" className="sign-ways" onSubmit={(event) => noteWay((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? "")}>
          {ways.outside.map((one) => (
            <button key={one} type="submit" name="do" value={one} className="sign-way" data-doing={doing === one || undefined} data-stop="">
              <Logo way={one} />
              <span>Continue with {OUTSIDE_NAMES[one]}</span>
              {isHere && last === one && <small>Last time</small>}
            </button>
          ))}
        </Form>
      )}
      {ways.outside.length > 0 && <p className="sign-or">or</p>}
      <Form
        method="post"
        className="sign-mail"
        onSubmit={(event) => {
          noteWay("mail");
          const isWithPassword = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "password";
          onPassword(isWithPassword ? String(new FormData(event.currentTarget).get("password")) : null);
        }}
      >
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete={showsPassword ? "username" : "email"}
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint={showsPassword ? "next" : "send"}
          required
          defaultValue={isWrong?.email}
          problem={isWrong?.why === "email" ? "Is that right? We can’t send mail there." : null}
        />
        {showsPassword && (
          <PasswordField
            isNew={isNew}
            shortest={shortest}
            longest={longest}
            hasFocus={withPassword}
            problem={isWrong?.why === "password" ? "Email and password don’t go together." : isWrong?.why === "short" ? `Use at least ${shortest} characters.` : null}
          />
        )}
        {/* The keys keep them apart. Without them the button "Use a password" would turn into the one that sends a link while it is being pressed, and send it. */}
        {showsPassword ? (
          <Fragment key="password">
            <button type="submit" name="do" value="password" className="button" data-doing={doing === "password" || undefined}>
              {isNew ? "Sign up" : "Sign in"}
            </button>
            {ways.mail && (
              <p className="sign-other">
                {/* Without a password there is nothing to check, so these leave that field alone. */}
                <button type="submit" name="do" value="link" formNoValidate className="link">
                  Email me a link instead
                </button>
                {!isNew && (
                  <button type="submit" name="do" value="forgot" formNoValidate className="link">
                    New password
                  </button>
                )}
              </p>
            )}
          </Fragment>
        ) : (
          <Fragment key="link">
            {ways.mail && (
              <button type="submit" name="do" value="link" className="button" data-doing={doing === "link" || undefined}>
                <Icon name="mail" />
                Email me a link
              </button>
            )}
            <p className="sign-other">
              <button type="button" className="link" onClick={() => setWithPassword(true)}>
                {isNew ? "Choose a password" : "Use a password"}
              </button>
            </p>
          </Fragment>
        )}
      </Form>
      <p className="sign-swap">
        {isNew ? "Been here before?" : "New here?"}{" "}
        <Link to={`${isNew ? "/sign-in" : "/sign-up"}${query}`} replace viewTransition>
          {isNew ? "Sign in" : "Sign up"}
        </Link>
      </p>
    </>
  );
}

/** Another link can be had after so many seconds. */
const NEXT_LINK = 30;

function CheckMail({ email, again }: { email: string; /** What to ask for once more. */ again: Record<string, string> }) {
  const submit = useSubmit();
  const { pathname, search } = useLocation();
  const head = useRef<HTMLHeadingElement>(null);
  const [left, setLeft] = useState(NEXT_LINK);
  useEffect(() => head.current!.focus({ preventScroll: true }), []);
  useEffect(() => {
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  const mailbox = mailboxOf(email);
  return (
    <div className="sign-sent">
      <span className="sign-letter" aria-hidden="true">
        <Icon name="mail" />
      </span>
      <h1 ref={head} tabIndex={-1}>
        Check your mail
      </h1>
      <p className="sign-why">
        We’ve sent a link to <b>{email}</b>. Open it, and you’re in.
      </p>
      {mailbox && (
        <a href={mailbox.address} className="button" target="_blank" rel="noreferrer">
          Open {mailbox.name}
          <Icon name="out" />
        </a>
      )}
      <Form
        method="post"
        className="sign-other"
        onSubmit={(event) => {
          event.preventDefault();
          setLeft(NEXT_LINK);
          void submit({ ...again, email }, { method: "post" });
        }}
      >
        <input type="hidden" name="email" value={email} />
        <button type="submit" name="do" value="link" className="link" disabled={left > 0}>
          {left > 0 ? `Send another in ${left} s` : "Send another"}
        </button>
        <Link to={`${pathname}${search}`} replace>
          Use another address
        </Link>
      </Form>
    </div>
  );
}
