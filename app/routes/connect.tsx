import { useState } from "react";
import { data, Link, redirect } from "react-router";
import { accountsFor, callerOf, own } from "../account/accounts.server";
import { coversFor } from "../account/covers.server";
import { OwnShelf } from "../components/account/shelf";
import { PageHead } from "../components/page-head";
import { useTaste } from "../taste/store.ts";
import type { Route } from "./+types/connect";
import "../account.css";
import "../connect.css";
import * as say from "../texts/connect.tsx";
import { withoutRoot } from "../../core/language.ts";

export const headers = () => ({ "cache-control": "no-store", "referrer-policy": "no-referrer" });

export async function loader({ request, url }: Route.LoaderArgs) {
  const accounts = accountsFor(request);
  if (!accounts) throw data(null, { status: 404 });
  const guide = withoutRoot(url.pathname) === "/use-with-ai";
  const { somebody } = await accounts.who(callerOf(request));
  if (!guide && !somebody) return redirect("/sign-in?to=%2Fconnect", { headers: own() });
  const app = !guide && somebody && await accounts.apps.pending(request.headers, somebody.id);
  return data({ guide, app: app || null, address: accounts.origin + "/mcp", covers: await coversFor() }, { headers: own() });
}

export default function Connect({ loaderData: { guide, address, app, covers } }: Route.ComponentProps) {
  const { form } = useTaste();
  return (
    <main id="content" className="sign-page connect-app">
      <PageHead title={guide ? say.appTitles.guide : say.appTitles.connect} path={null} />
      <OwnShelf form={form} others={covers} />
      <div className="sign-desk">
        {guide ? <Guide address={address} /> : app ? <Consent key={app.proof} app={app} /> : (
          <>
            <h1>{say.requestEnded}</h1>
            <p className="sign-why">{say.startAgain}</p>
            <p className="sign-swap"><Link to="/use-with-ai">{say.appTitles.connect}</Link></p>
          </>
        )}
      </div>
    </main>
  );
}

function Guide({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <h1>{say.bringGames}</h1>
      <p className="sign-why">{say.sendList}</p>
      <div className="sign-ways">
        <b>{say.addServer}</b>
        <button type="button" className="sign-way app-address" onClick={() => void navigator.clipboard.writeText(address).then(() => setCopied(true))}>
          <span>{address}</span><small aria-live="polite">{copied ? say.copied : say.copy}</small>
        </button>
        <p>{say.thenChoose}</p>
      </div>
      <blockquote className="app-example">{say.example}</blockquote>
      <p className="sign-swap"><Link to="/account">{say.manageApps}</Link></p>
    </>
  );
}

function Consent({ app }: { app: NonNullable<Route.ComponentProps["loaderData"]["app"]> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(app.scopes.length > 0);
  async function answer(form: FormData) {
    setBusy(true);
    try {
      const response = await fetch("/oauth/answer", { method: "POST", body: form, cache: "no-store" });
      if (response.ok) return location.replace((await response.json()).back);
    } catch {
      // The request may already have been used.
    }
    setFailed(true);
  }
  return (
    <>
      <h1>{say.connectThis}</h1>
      <p className="sign-why">{say.asks(<b>{app.name}</b>)}</p>
      <p className="sign-why">{say.anyoneCan(<b>{app.destination}</b>)}</p>
      <form className="sign-ways" method="post" action="/oauth/answer"
        onChange={(event) => setSelected(new FormData(event.currentTarget).has("scope"))}
        onSubmit={(event) => {
          event.preventDefault();
          void answer(new FormData(event.currentTarget, event.nativeEvent.submitter));
        }}>
        <input type="hidden" name="proof" value={app.proof} />
        {app.scopes.includes("list:read") && <label className="sign-way"><input type="checkbox" name="scope" value="list:read" defaultChecked />{say.readMine}</label>}
        {app.scopes.includes("list:write") && <label className="sign-way"><input type="checkbox" name="scope" value="list:write" defaultChecked />{say.changeMine}</label>}
        <p className="sign-why">{say.disconnectAnytime}</p>
        <button className="button" name="allow" value="yes" disabled={!selected || busy}>{say.allow}</button>
        <button className="button quiet" name="allow" value="no" disabled={busy}>{say.cancel}</button>
        {failed && <p role="alert">{say.startAgain}</p>}
      </form>
    </>
  );
}
