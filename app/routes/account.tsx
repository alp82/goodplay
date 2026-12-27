import { type ReactNode, useEffect, useState } from "react";
import { data, Link, redirect, useFetcher, useLoaderData, useNavigate, useRevalidator, useSearchParams } from "react-router";
import type { Accounts, Caller, Somebody } from "../../core/accounts/index.ts";
import { OUTSIDE_WAYS, type OutsideWay } from "../../core/accounts/ways.ts";
import { logFailure } from "../../core/log.ts";
import { accountsFor, callerOf, isFromHere, own } from "../account/accounts.server";
import { withBody } from "../body.ts";
import { leaveHere, type Leaving } from "../account/leave.ts";
import { games, mailboxOf, OUTSIDE_NAMES, PROBLEMS, toWait } from "../account/words.ts";
import { Field } from "../components/account/field";
import { Logo } from "../components/account/logos";
import { OwnShelf } from "../components/account/shelf";
import { Icon } from "../components/icons";
import { PageHead } from "../components/page-head";
import { gameCount } from "../taste/imported.ts";
import { useIsHere, useTaste } from "../taste/store.ts";
import type { Route } from "./+types/account";
import "../account.css";

export async function loader({ request }: Route.LoaderArgs) {
  const accounts = accountsFor(request);
  if (!accounts) throw data(null, { status: 404 });
  const { somebody, headers: cookies } = await accounts.who(callerOf(request), { renew: true });
  if (!somebody) return redirect("/sign-in?to=%2Faccount", { headers: own(cookies) });
  const details = await accounts.details(somebody);
  return data({ id: somebody.id, ...details, apps: await accounts.apps.connected(somebody.id), ways: accounts.ways }, { headers: cookies });
}

/** What is here is about one person, or about a link that only they have. */
export const headers = () => ({ "cache-control": "no-store" });

type Answer =
  | { is: "sent"; email: string; what: "address" | "password" }
  | { is: "wait"; wait: number; isFull?: boolean }
  | { is: "no"; why: "email"; email: string }
  | { is: "done" | "last" | "failed" };

const reply = (body: Answer, cookies?: Headers) => data(body, { headers: cookies });

interface Asked {
  accounts: Accounts;
  caller: Caller;
  somebody: Somebody;
  /** What stands in this field of the form. */
  text: (name: string) => string;
}

/** What somebody can do with their account here. The page asks for it with `do`. */
const WISHES = {
  async connect({ accounts, caller, text }: Asked) {
    const way = accounts.ways.outside.find((one) => one === text("way"));
    if (!way) return reply({ is: "failed" });
    const left = await accounts.leaveFor(way, caller, { to: "/account", connect: true });
    return left.is === "wait" ? reply(left) : redirect(left.address, { headers: own(left.headers) });
  },
  async disconnect({ accounts, caller, somebody, text }: Asked) {
    const way = ([...OUTSIDE_WAYS, "credential"] as const).find((one) => one === text("way"));
    return reply({ is: way && (await accounts.disconnect(somebody, way, caller)) ? "done" : "last" });
  },
  async address({ accounts, caller, somebody, text }: Asked) {
    if (somebody.email !== null) return reply({ is: "failed" });
    const email = text("email").trim();
    const sent = await accounts.askForLink(caller, { what: "address", email, account: somebody.id, to: "/account" });
    if (sent.is === "sent") return reply({ is: "sent", email, what: "address" }, sent.headers);
    return reply(sent.is === "wait" ? sent : { is: "no", why: "email", email });
  },
  async password({ accounts, caller, somebody: { email } }: Asked) {
    if (email === null) return reply({ is: "failed" });
    const sent = await accounts.askForLink(caller, { what: "password", email, to: "/account" });
    if (sent.is === "sent") return reply({ is: "sent", email, what: "password" }, sent.headers);
    return reply(sent.is === "wait" ? sent : { is: "failed" });
  },
  async revoke({ accounts, somebody, text }: Asked) {
    await accounts.apps.disconnect(somebody.id, text("grant"));
    return reply({ is: "done" });
  },
  async elsewhere({ accounts, caller }: Asked) {
    await accounts.signOutElsewhere(caller);
    return reply({ is: "done" });
  },
};

export async function action({ request }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) throw data(null, { status: 403 });
  try {
    const [form, caller] = [await withBody(request).formData(), callerOf(request)];
    const text = (name: string) => String(form.get(name) ?? "");
    const { somebody, headers: cookies } = await accounts.who(caller);
    if (!somebody) return redirect("/sign-in?to=%2Faccount", { headers: own(cookies) });
    // In another tab they may have signed in to another account since. What they see on this page isn't about that one.
    if (text("account") !== somebody.id) return redirect("/account", { headers: own(cookies) });
    const wish = Object.entries(WISHES).find(([name]) => name === text("do"))?.[1];
    return wish ? await wish({ accounts, caller, somebody, text }) : reply({ is: "failed" });
  } catch (error) {
    logFailure("Changing an account", error);
    return reply({ is: "failed" });
  }
}

export default function Account({ loaderData }: Route.ComponentProps) {
  const { email, hasPassword, outside, devices, ways } = loaderData;
  const isHere = useIsHere();
  const list = useTaste();
  const { form, link } = list;
  const { revalidate } = useRevalidator();
  // The initial join may still be on its way. Once it arrives, losing it
  // takes the details away immediately, even while the next page loads.
  const matches = link?.is === "in" && link.account === loaderData.id;
  const [seen, setSeen] = useState(false);
  if (matches && !seen) setSeen(true);
  const gone = !matches && (seen || link?.is === "in");
  useEffect(() => {
    if (gone) void revalidate();
  }, [gone, revalidate]);
  const [params] = useSearchParams();
  if (gone) return null;
  const problem = PROBLEMS.get(params.get("problem") ?? "");
  const way = OUTSIDE_WAYS.find((one) => one === params.get("way"));
  const shown = OUTSIDE_WAYS.filter((one) => ways.outside.includes(one) || outside.includes(one));
  /** Without another way in, the last one can't be taken away. */
  const isLast = (one: OutsideWay) => (email === null || !ways.mail) && outside.every((other) => other === one);
  // The server counts them until the browser has its own list open, so that nothing changes its place.
  const count = isHere ? gameCount(list) : loaderData.games;
  return (
    <main id="content" className="account" data-shelf={count > 0 || undefined}>
      <PageHead title="Your account" path={null} />
      <meta name="robots" content="noindex" />
      {count > 0 && <OwnShelf steam={list.steam} form={form} others={[]} />}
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
        <section>
          <h2>Connected apps</h2>
          <ul className="ways">
            {loaderData.apps.map((app) => <Connected key={app.id} app={app} />)}
          </ul>
          <p className="account-games"><Link to="/use-with-ai">Bring your games over with AI</Link></p>
        </section>
        <Leave key={loaderData.id} account={loaderData.id} count={count} devices={devices} apps={loaderData.apps.length} />
      </div>
    </main>
  );
}

function Connected({ app }: { app: Route.ComponentProps["loaderData"]["apps"][number] }) {
  const { Form: Own, data: answer } = useFetcher<Answer>();
  const access = app.scopes.map((s) => s === "list:read" ? "Read" : "Change").join(" and ");
  return (
    <Way sign={<Icon name="check" />} name={app.name} state={troubleText(answer) ?? <span className="app-name">{app.destination} · {access}</span>} isOn>
      <Own method="post">
        <Whose />
        <input type="hidden" name="grant" value={app.id} />
        <button type="submit" className="button quiet" name="do" value="revoke">Disconnect</button>
      </Own>
    </Way>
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
  if (answer?.is === "wait") return toWait(answer);
  if (answer?.is === "failed") return "That didn’t work. Try it again.";
  return answer?.is === "last" ? "It’s your only way in." : null;
}

/** Leaving this browser, the others, or for good. */
function Leave({ account, count, devices, apps }: { account: string; count: number; devices: number; apps: number }) {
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
          {(others > 0 || apps > 0) && (
            <elsewhere.Form method="post">
              <Whose />
              <button type="submit" name="do" value="elsewhere" className="button quiet" data-doing={elsewhere.state !== "idle" || undefined}>
                Sign out {apps > 0 ? (others > 0 ? "other devices and apps" : "all apps") : others === 1 ? "the other device" : `${others.toLocaleString("en")} other devices`}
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
