import { type ReactNode, useEffect, useState } from "react";
import { data, Link, redirect, useFetcher, useLoaderData, useNavigate, useRevalidator, useSearchParams } from "react-router";
import { OUTSIDE_WAYS, type OutsideWay } from "../../core/accounts/ways.ts";
import { accountsFor, callerOf, isFromHere, own, report } from "../account/accounts.server";
import { leaveHere, type Leaving } from "../account/leave.ts";
import { games, inMinutes, mailboxOf, OUTSIDE_NAMES, PROBLEMS } from "../account/words.ts";
import { Field } from "../components/account/field";
import { Logo } from "../components/account/logos";
import { OwnShelf } from "../components/account/shelf";
import { Icon } from "../components/icons";
import { useIsHere, useTaste } from "../taste/store.ts";
import type { Route } from "./+types/account";
import "../account.css";

export async function loader({ request }: Route.LoaderArgs) {
  const accounts = accountsFor(request);
  if (!accounts) throw data(null, { status: 404 });
  const { somebody, headers: cookies } = await accounts.who(callerOf(request), { renew: true });
  if (!somebody) return redirect("/sign-in?to=%2Faccount", { headers: own(cookies) });
  const details = await accounts.details(somebody);
  return data({ id: somebody.id, ...details, ways: accounts.ways }, { headers: cookies });
}

/** What is here is about one person, or about a link that only they have. */
export const headers = () => ({ "cache-control": "no-store" });

type Answer =
  | { is: "sent"; email: string; what: "address" | "password" }
  | { is: "wait"; wait: number }
  | { is: "no"; why: "email"; email: string }
  | { is: "done" | "last" | "failed" };

export async function action({ request }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) throw data(null, { status: 403 });
  const answer = (body: Answer, cookies?: Headers) => data(body, { headers: cookies });
  try {
    const [form, caller] = [await request.formData(), callerOf(request)];
    const text = (name: string) => String(form.get(name) ?? "");
    const { somebody, headers: cookies } = await accounts.who(caller);
    const wish = text("do");
    if (!somebody) return redirect("/sign-in?to=%2Faccount", { headers: own(cookies) });
    // In another tab they may have signed in to another account since. What they see on this page isn't about that one.
    if (text("account") !== somebody.id) return redirect("/account", { headers: own(cookies) });

    const way = OUTSIDE_WAYS.find((one) => one === text("way"));
    if (wish === "connect" && way && accounts.ways.outside.includes(way)) {
      const left = await accounts.leaveFor(way, caller, { to: "/account", connect: true });
      return left.is === "wait" ? answer(left) : redirect(left.address, { headers: own(left.headers) });
    }
    if (wish === "disconnect") {
      const taken = way ?? (text("way") === "credential" ? "credential" : null);
      return answer({ is: taken && (await accounts.disconnect(somebody, taken)) ? "done" : "last" });
    }
    if (wish === "address" && somebody.email === null) {
      const email = text("email").trim();
      const sent = await accounts.askForLink(caller, { what: "address", email, account: somebody.id, to: "/account" });
      return sent.is === "sent" ? answer({ is: "sent", email, what: "address" }, sent.headers) : sent.is === "wait" ? answer(sent) : answer({ is: "no", why: "email", email });
    }
    if (wish === "password" && somebody.email !== null) {
      const sent = await accounts.askForLink(caller, { what: "password", email: somebody.email, to: "/account" });
      return sent.is === "sent" ? answer({ is: "sent", email: somebody.email, what: "password" }, sent.headers) : answer(sent.is === "wait" ? sent : { is: "failed" });
    }
    if (wish === "elsewhere") {
      await accounts.signOutElsewhere(caller);
      return answer({ is: "done" });
    }
    return answer({ is: "failed" });
  } catch (error) {
    report("Changing an account", error);
    return answer({ is: "failed" });
  }
}

export default function Account({ loaderData }: Route.ComponentProps) {
  const { email, hasPassword, outside, devices, ways } = loaderData;
  const isHere = useIsHere();
  const { form, link } = useTaste();
  const { revalidate } = useRevalidator();
  // Another tab has signed in to another account.
  const isOther = link?.is === "in" && link.account !== loaderData.id;
  useEffect(() => {
    if (isOther) void revalidate();
  }, [isOther, revalidate]);
  const [params] = useSearchParams();
  const problem = PROBLEMS[params.get("problem") as keyof typeof PROBLEMS];
  const way = OUTSIDE_WAYS.find((one) => one === params.get("way"));
  const shown = OUTSIDE_WAYS.filter((one) => ways.outside.includes(one) || outside.includes(one));
  /** Without another way in, the last one can't be taken away. */
  const isLast = (one: OutsideWay) => (email === null || !ways.mail) && outside.every((other) => other === one);
  // The server counts them until the browser has its own list open, so that nothing changes its place.
  const count = isHere ? form.games.length : loaderData.games;
  return (
    <main id="content" className="account" data-shelf={count > 0 || undefined}>
      <title>Your account - Goodplay</title>
      <meta name="robots" content="noindex" />
      {count > 0 && <OwnShelf form={form} others={[]} />}
      <div className="account-desk">
        <h1>Your account</h1>
        <p className="account-games">
          {count > 0 ? (
            <>
              <Icon name="check" />
              <span>
                <Link to="/for-you?show=rated">{games(count)}</Link> saved
              </span>
            </>
          ) : (
            <span>
              No games saved yet. <Link to="/for-you">Rate a few</Link>
            </span>
          )}
        </p>
        {problem && (
          <p className="sign-problem" role="alert">
            {problem(way ? OUTSIDE_NAMES[way] : "that")}
          </p>
        )}
        <section>
          <h2>Ways to sign in</h2>
          <ul className="ways">
            <MailWay email={email} canMail={ways.mail} />
            {email !== null && ways.mail && <PasswordWay hasPassword={hasPassword} />}
            {shown.map((one) => (
              <OutsideOne key={one} way={one} isConnected={outside.includes(one)} canConnect={ways.outside.includes(one)} isLast={isLast(one)} />
            ))}
          </ul>
        </section>
        <Leave key={loaderData.id} account={loaderData.id} count={count} devices={devices} />
      </div>
    </main>
  );
}

/** Says with each form whose account this page shows. */
const Whose = () => <input type="hidden" name="account" value={useLoaderData<typeof loader>().id} />;

/** One way to sign in: what it is, how it stands, and what can be done about it. */
function Way({ sign, name, state, isOn, children }: { sign: ReactNode; name: string; state: ReactNode; isOn: boolean; children?: ReactNode }) {
  return (
    <li className="way" data-on={isOn || undefined}>
      {sign}
      <span className="way-words">
        <b>{name}</b>
        <small>{state}</small>
      </span>
      {children}
    </li>
  );
}

function MailWay({ email, canMail }: { email: string | null; canMail: boolean }) {
  const { Form: Own, data: answer, state } = useFetcher<Answer>();
  const [adds, setAdds] = useState(false);
  const sign = <span className="logo"><Icon name="mail" /></span>;
  if (email !== null) return <Way sign={sign} name={email} state={canMail ? "Link by mail" : "Your address"} isOn />;
  if (!canMail) return null;
  if (answer?.is === "sent") return <Way sign={sign} name="Check your mail" state={<SentTo email={answer.email} />} isOn={false} />;
  return (
    <Way sign={sign} name="Email" state="Not added" isOn={false}>
      {adds ? (
        <Own method="post" className="way-more">
          <Whose />
          <Field
            label="Email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} enterKeyHint="send" required hasFocus
            problem={answer?.is === "no" ? "Is that right? We can’t send mail there." : troubleText(answer)}
          />
          <button type="submit" name="do" value="address" className="button" data-doing={state !== "idle" || undefined}>
            Send a link
          </button>
        </Own>
      ) : (
        <button type="button" className="button quiet" onClick={() => setAdds(true)}>
          Add
        </button>
      )}
    </Way>
  );
}

function PasswordWay({ hasPassword }: { hasPassword: boolean }) {
  const { Form: Own, data: answer, state } = useFetcher<Answer>();
  const sign = <span className="logo"><Icon name="key" /></span>;
  if (answer?.is === "sent") return <Way sign={sign} name="Check your mail" state={<SentTo email={answer.email} />} isOn={hasPassword} />;
  return (
    <Way sign={sign} name="Password" state={troubleText(answer) ?? (hasPassword ? "Set" : "None")} isOn={hasPassword}>
      <Own method="post">
        <Whose />
        <button type="submit" name="do" value="password" className="button quiet" data-doing={state !== "idle" || undefined}>
          {hasPassword ? "Change" : "Choose one"}
        </button>
      </Own>
    </Way>
  );
}

function OutsideOne({ way, isConnected, canConnect, isLast }: { way: OutsideWay; isConnected: boolean; canConnect: boolean; isLast: boolean }) {
  const { Form: Own, data: answer, state } = useFetcher<Answer>();
  return (
    <Way sign={<Logo way={way} />} name={OUTSIDE_NAMES[way]} state={troubleText(answer) ?? (isConnected ? (isLast ? "Connected, and your only way in" : "Connected") : "Not connected")} isOn={isConnected}>
      {(isConnected ? !isLast : canConnect) && (
        <Own method="post">
          <Whose />
          <input type="hidden" name="way" value={way} />
          <button type="submit" name="do" value={isConnected ? "disconnect" : "connect"} className="button quiet" data-doing={state !== "idle" || undefined} aria-label={`${isConnected ? "Remove" : "Connect"} ${OUTSIDE_NAMES[way]}`}>
            {isConnected ? "Remove" : "Connect"}
          </button>
        </Own>
      )}
    </Way>
  );
}

function SentTo({ email }: { email: string }) {
  const mailbox = mailboxOf(email);
  return (
    <>
      The link is on its way to {email}.{" "}
      {mailbox && (
        <a href={mailbox.address} target="_blank" rel="noreferrer">
          Open {mailbox.name}
        </a>
      )}
    </>
  );
}

function troubleText(answer: Answer | undefined): string | null {
  if (answer?.is === "wait") return `That was a lot of tries. Go on ${inMinutes(answer.wait)}.`;
  if (answer?.is === "failed") return "That didn’t work. Try it again.";
  return answer?.is === "last" ? "It’s your only way in." : null;
}

/** Leaving this browser, the others, or for good. */
function Leave({ account, count, devices }: { account: string; count: number; devices: number }) {
  const navigate = useNavigate();
  const elsewhere = useFetcher<Answer>();
  const [doing, setDoing] = useState<Leaving | null>(null);
  const [isSure, setIsSure] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const others = elsewhere.data?.is === "done" ? 0 : devices - 1;

  const leave = async (how: Leaving) => {
    setDoing(how);
    setProblem(null);
    const trouble = await leaveHere(how, account);
    setDoing(null);
    setProblem(trouble);
    if (!trouble) void navigate("/", { replace: true });
  };
  return (
    <section className="account-leave">
      {isSure ? (
        <fieldset aria-label="Delete your account?">
          <p>
            <b>Delete your account{count > 0 && ` and your ${games(count)}`} for good?</b>
          </p>
          <button type="button" className="button danger" onClick={() => void leave("delete")} data-doing={doing === "delete" || undefined}>
            Delete it all
          </button>
          <button type="button" className="button quiet" onClick={() => setIsSure(false)}>
            Keep it
          </button>
        </fieldset>
      ) : (
        <div>
          <button type="button" className="button" onClick={() => void leave("out")} data-doing={doing === "out" || undefined}>
            Sign out
          </button>
          {others > 0 && (
            <elsewhere.Form method="post">
              <Whose />
              <button type="submit" name="do" value="elsewhere" className="button quiet" data-doing={elsewhere.state !== "idle" || undefined}>
                Sign out {others === 1 ? "the other device" : `${others.toLocaleString("en")} other devices`}
              </button>
            </elsewhere.Form>
          )}
          <button type="button" className="link" onClick={() => setIsSure(true)}>
            Delete account
          </button>
        </div>
      )}
      {problem && (
        <p className="sign-problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
