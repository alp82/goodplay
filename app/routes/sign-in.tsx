import { type FormEvent, Fragment, useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useLocation, useNavigate, useNavigation, useSearchParams, useSubmit } from "react-router";
import { isPassword, LONGEST_PASSWORD, SHORTEST_PASSWORD } from "../../core/accounts/index.ts";
import { OUTSIDE_WAYS, type OutsideWay } from "../../core/accounts/ways.ts";
import { logFailure } from "../../core/log.ts";
import { accountsFor, callerOf, hasSession, isFromHere, own } from "../account/accounts.server";
import { withBody } from "../body.ts";
import { coversFor } from "../account/covers.server.ts";
import { useSignedIn } from "../account/keep.ts";
import { pathWithin } from "../account/path.ts";
import { lastWay, noteWay } from "../account/last-way.ts";
import { games, mailboxOf, OUTSIDE_NAMES, PROBLEMS, toWait } from "../account/words.ts";
import { AccountIcon, Field, PasswordField } from "../components/account/field";
import { Logo } from "../components/account/logos";
import { OwnShelf } from "../components/account/shelf";
import { Icon } from "../components/icons";
import { PageHead } from "../components/page-head";
import { gameCount } from "../taste/imported.ts";
import { useIsHere, useTaste } from "../taste/store.ts";
import type { Route } from "./+types/sign-in";
import "../account.css";
import * as say from "../texts/account.tsx";
import * as signSay from "../texts/sign-in.tsx";
import * as fieldsSay from "../texts/fields.ts";
import { withoutRoot } from "../../core/language.ts";

/** One page for both, because Google, Steam, Discord and a link by mail don't care whether somebody is new. Only a password does. */
export async function loader({ request }: Route.LoaderArgs) {
  const accounts = accountsFor(request);
  if (!accounts) throw data(null, { status: 404 });
  const url = new URL(request.url);
  if (hasSession(request)) {
    const { somebody } = await accounts.who(callerOf(request));
    if (somebody) return redirect(pathWithin(url.searchParams.get("to")), { headers: own() });
  }
  return data({ ways: accounts.ways, covers: await coversFor(), shortest: SHORTEST_PASSWORD, longest: LONGEST_PASSWORD });
}

/** What is here is about one person, or about a link that only they have. */
export const headers = () => ({ "cache-control": "no-store" });

type Answer =
  | { is: "sent"; email: string; what: "enter" | "password" }
  | { is: "wait"; wait: number; isFull?: boolean }
  | { is: "no"; why: "email" | "password" | "short"; email: string }
  | { is: "failed" };

export async function action({ request, url }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) throw data(null, { status: 403 });
  const answer = (body: Answer, cookies?: Headers) => data(body, { headers: cookies });
  try {
    const [form, caller] = [await withBody(request).formData(), callerOf(request)];
    const text = (name: string) => String(form.get(name) ?? "");
    const [to, wish, email, password] = [pathWithin(url.searchParams.get("to")), text("do"), text("email").trim(), text("password")];
    const way = OUTSIDE_WAYS.find((one) => one === wish);
    if (way) {
      if (!accounts.ways.outside.includes(way)) return answer({ is: "failed" });
      const left = await accounts.leaveFor(way, caller, { to, connect: false });
      return left.is === "wait" ? answer(left) : redirect(left.address, { headers: own(left.headers) });
    }
    // The address of the page. The request's own one ends in ".data" when a script asks.
    const isNew = withoutRoot(url.pathname) === "/sign-up";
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
    logFailure("Signing in", error);
    return answer({ is: "failed" });
  }
}

export default function SignIn({ loaderData, actionData, matches }: Route.ComponentProps) {
  const isNew = useLocation().pathname === "/sign-up";
  const [params] = useSearchParams();
  const isHere = useIsHere();
  const list = useTaste();
  const { form } = list;
  const count = isHere ? gameCount(list) : 0;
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
    <main id="content" className="sign-page">
      <PageHead title={isNew ? signSay.signUp : fieldsSay.signIn} path={null} />
      <meta name="robots" content="noindex" />
      <OwnShelf steam={list.steam} form={form} others={loaderData.covers} />
      <div className="sign-desk">
        {answer?.is === "sent" ? (
          <CheckMail email={answer.email} again={answer.what === "password" ? { do: "forgot" } : isNew && password ? { do: "password", password } : { do: "link" }} />
        ) : (
          <>
            <h1>{count > 0 ? signSay.saveYours(count, games(count)) : isNew ? signSay.signUp : fieldsSay.signIn}</h1>
            <p className="sign-why">{count > 0 ? signSay.everyDevice(isNew) : signSay.yourGames}</p>
            <Ways {...loaderData} isNew={isNew} answer={answer} onPassword={setPassword} />
          </>
        )}
      </div>
    </main>
  );
}

type Problem = Exclude<Answer, { is: "sent" }>;

interface WaysProps {
  ways: { outside: OutsideWay[]; mail: boolean };
  shortest: number;
  longest: number;
  isNew: boolean;
  answer: Problem | undefined;
  /** Somebody sends the form with this password, or without one. */
  onPassword: (password: string | null) => void;
}

function Ways({ ways, answer, ...rest }: WaysProps) {
  const [params] = useSearchParams();
  const { formData, state } = useNavigation();
  const doing = state === "idle" ? null : String(formData?.get("do") ?? "");
  const text = answer ? textOf(answer) : problemIn(params);
  return (
    <>
      {text && (
        <p className="sign-problem" role="alert">
          {text}
        </p>
      )}
      {ways.outside.length > 0 && (
        <>
          <OutsideWays ways={ways.outside} doing={doing} />
          <p className="sign-or">{signSay.or}</p>
        </>
      )}
      <ByMail hasMail={ways.mail} doing={doing} isWrong={answer?.is === "no" ? answer : null} {...rest} />
      <p className="sign-swap">
        {rest.isNew ? signSay.beenHere : signSay.newHere}{" "}
        <Link to={`${rest.isNew ? "/sign-in" : "/sign-up"}${params.size > 0 ? `?${params}` : ""}`} replace viewTransition>
          {rest.isNew ? fieldsSay.signIn : signSay.signUp}
        </Link>
      </p>
    </>
  );
}

/** What went wrong here. A wrong word in a field is said below that field. */
function textOf(answer: Problem): string | null {
  if (answer.is === "wait") return toWait(answer);
  return answer.is === "failed" ? say.failed : null;
}

/** What went wrong at Google, Steam or Discord. */
function problemIn(params: URLSearchParams): string | null {
  const way = OUTSIDE_WAYS.find((one) => one === params.get("way"));
  return PROBLEMS.get(params.get("problem") ?? "")?.(way ? OUTSIDE_NAMES[way] : say.thatWay) ?? null;
}

function OutsideWays({ ways, doing }: { ways: OutsideWay[]; doing: string | null }) {
  const isHere = useIsHere();
  const last = isHere ? lastWay() : null;
  return (
    <Form method="post" className="sign-ways" onSubmit={(event) => noteWay(pressedIn(event) ?? "")}>
      {ways.map((one) => (
        <button key={one} type="submit" name="do" value={one} className="sign-way" data-doing={doing === one || undefined} data-stop="">
          <Logo way={one} />
          <span>{signSay.continueWith(OUTSIDE_NAMES[one])}</span>
          {last === one && <small>{signSay.lastTime}</small>}
        </button>
      ))}
    </Form>
  );
}

/** What the button stands for that sends a form. */
const pressedIn = ({ nativeEvent }: FormEvent) => (nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? null;

interface ByMailProps extends Pick<WaysProps, "shortest" | "longest" | "isNew" | "onPassword"> {
  /** Without a mail service there are only passwords. */
  hasMail: boolean;
  doing: string | null;
  isWrong: Extract<Answer, { is: "no" }> | null;
}

function ByMail({ hasMail, shortest, longest, isNew, doing, isWrong, onPassword }: ByMailProps) {
  const [params] = useSearchParams();
  const [withPassword, setWithPassword] = useState(false);
  const wrongPassword = isWrong && isWrong.why !== "email" ? (isWrong.why === "short" ? signSay.tooShort(shortest) : signSay.wrongPair) : null;
  // The page may have come back without any script, and what was wrong must still be there to correct.
  // "It wasn't me" in the mail about a changed password leads here, to a new one.
  const showsPassword = withPassword || params.has("forgot") || wrongPassword !== null;
  return (
    <Form
      method="post"
      className="sign-mail"
      onSubmit={(event) => {
        noteWay("mail");
        onPassword(pressedIn(event) === "password" ? String(new FormData(event.currentTarget).get("password")) : null);
      }}
    >
      <Field
        label={say.email}
        name="email"
        type="email"
        autoComplete={showsPassword ? "username" : "email"}
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint={showsPassword ? "next" : "send"}
        required
        defaultValue={isWrong?.email}
        problem={isWrong?.why === "email" ? say.wrongEmail : null}
      />
      {/* The keys keep them apart. Without them the button "Use a password" would turn into the one that sends a link while it is being pressed, and send it. */}
      {showsPassword ? (
        <Fragment key="password">
          <PasswordField isNew={isNew} shortest={shortest} longest={longest} hasFocus={withPassword} problem={wrongPassword} />
          <button type="submit" name="do" value="password" className="button" data-doing={doing === "password" || undefined}>
            {isNew ? signSay.signUp : fieldsSay.signIn}
          </button>
          {hasMail && (
            <p className="sign-other">
              {/* Without a password there is nothing to check, so these leave that field alone. */}
              <button type="submit" name="do" value="link" formNoValidate className="link">
                {signSay.linkInstead}
              </button>
              {!isNew && (
                <button type="submit" name="do" value="forgot" formNoValidate className="link">
                  {signSay.newPassword}
                </button>
              )}
            </p>
          )}
        </Fragment>
      ) : (
        <Fragment key="link">
          {hasMail && (
            <button type="submit" name="do" value="link" className="button" data-doing={doing === "link" || undefined}>
              <AccountIcon name="mail" />
              {signSay.mailLink}
            </button>
          )}
          <p className="sign-other">
            <button type="button" className="link" onClick={() => setWithPassword(true)}>
              {isNew ? fieldsSay.choosePassword : signSay.byPassword}
            </button>
          </p>
        </Fragment>
      )}
    </Form>
  );
}

/** Another link can be had after so many seconds. */
const NEXT_LINK = 30;

function CheckMail({ email, again }: { email: string; /** What to ask for once more. */ again: Record<string, string> }) {
  const submit = useSubmit();
  const { pathname, search } = useLocation();
  const head = useRef<HTMLHeadingElement>(null);
  const [left, setLeft] = useState(NEXT_LINK);
  useEffect(() => {
    head.current!.focus({ preventScroll: true });
    // On a phone the button that led here stands further down.
    scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  const mailbox = mailboxOf(email);
  return (
    <div className="sign-sent">
      <span className="sign-letter" aria-hidden="true">
        <AccountIcon name="mail" />
      </span>
      <h1 ref={head} tabIndex={-1}>
        {say.checkMail}
      </h1>
      <p className="sign-why">
        {signSay.sentLink((text) => <b>{text}</b>, email)}
      </p>
      {mailbox && (
        <a href={mailbox.address} className="button" target="_blank" rel="noreferrer">
          {say.open(mailbox.name)}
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
          {signSay.sendAnother(left)}
        </button>
        <Link to={`${pathname}${search}`} replace>
          {signSay.otherAddress}
        </Link>
      </Form>
    </div>
  );
}
