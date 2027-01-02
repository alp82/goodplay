import { createContext, use } from "react";
import { Nonce } from "./policy.ts";

/** The only site whose visits are counted. A copy of this project at another address counts nothing. */
const REAL_SITE = "https://goodplay.gg";
const COUNTER = "https://a.alperortac.com/api/";
const SITE_ID = "9b7d5d8ba833";
const SCRIPT = `${COUNTER}script.js`;

/** What the policy has to allow for it: this one script, and nothing else from there. */
export const VISITS = { script: SCRIPT, answers: COUNTER };

export const countsVisits = (home: string | null): boolean => home === REAL_SITE;

/** Whether this page counts. The server says it, also for a page about an error, which has no data. The browser sees it in the page that it got. */
export const Counted = createContext(typeof document !== "undefined" && document.querySelector(`script[src="${SCRIPT}"]`) !== null);

/**
 * Runs in the page before Rybbit's script, and decides what leaves the browser,
 * whatever is set on Rybbit's server. Full paths and product events go through
 * so we see where people leave, what they use and who returns. Passwords,
 * sign-in links, private list links, names and mail addresses never leave.
 * Sent as text, so it can use nothing from outside of itself.
 */
function guard(counter: string, siteId: string): void {
  const send = window.fetch;
  const withoutHashOrQuery = (address: unknown) => String(address ?? "").split(/[?#]/)[0]!;
  const hasMail = (text: unknown) => /\S@\S/.test(String(text));
  /** The list that is on the page is public, and is the one in the address. Just after a link the page before can still be there. */
  const isPublicList = (path: string) => {
    const token = document.querySelector("[data-public-list]")?.getAttribute("data-public-list");
    return !!token && path.split("/").includes(token);
  };
  const isPrivatePath = (path: string) => /^\/+(?:de\/+)?(?:sign-in|sign-up|open-mail|steam-games|lists|connect|oauth|account|shared-list|share\/+list)(?:\/|$)/i.test(path);
  const safePath = (address: string, allowPublicList: boolean) => {
    let path = address;
    try {
      path = decodeURIComponent(address);
    } catch {
      // It isn't one that any page of ours has.
    }
    const prefix = /^\/+de(?=\/|$)/i.test(path) ? "/de" : "";
    if (/^\/+(?:de\/+)?shared-list\/+[^/]/i.test(path)) {
      return allowPublicList && isPublicList(path) ? path : `${prefix}/shared-list`;
    }
    if (/^\/+(?:de\/+)?share\/+list(?:\/|$)/i.test(path)) return `${prefix}/share/list`;
    if (/^\/+(?:de\/+)?sign-in\/+callback(?:\/|$)/i.test(path)) return `${prefix}/sign-in/callback`;
    return address;
  };
  const safeQuery = (pathname: string, search: string) => {
    const params = [...new URLSearchParams(search)].filter(([name, value]) => {
      if (hasMail(value)) return false;
      if (name === "ref" || name.startsWith("utm_")) return true;
      if (isPrivatePath(pathname)) return false;
      return /^(?:show|side|sort|q|play|genre|age|platform|from|to|more|less|lots|no|like|words)$/.test(name);
    });
    return params.length > 0 ? `?${new URLSearchParams(params)}` : "";
  };
  const safeTitle = (pathname: string) => {
    if (hasMail(document.title)) return "GoodPlay";
    if (/^\/+(?:de\/+)?shared-list(?:\/|$)/i.test(pathname) && !isPublicList(pathname)) return "GoodPlay";
    if (/^\/+(?:de\/+)?sign-in\/+mail(?:\/|$)/i.test(pathname)) return "GoodPlay";
    return document.title;
  };
  /** Where somebody comes from can be a page of ours as well; never leak a private list token or query. */
  const cameFrom = (address: string) => {
    const clean = withoutHashOrQuery(address);
    return clean.startsWith(location.origin) ? location.origin + safePath(clean.slice(location.origin.length), false) : clean;
  };
  const safeAccount = (value: unknown) => {
    const id = typeof value === "string" ? value : (window as { goodplayAccount?: unknown }).goodplayAccount;
    return typeof id === "string" && id.length > 0 && id.length <= 128 && !/[@\s]/.test(id) ? id : undefined;
  };
  const safeProps = (raw: unknown) => {
    if (!raw) return undefined;
    const parsed = typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown>) : (raw as Record<string, unknown>);
    const clean: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (/password|token|secret|cookie|email|mail/i.test(key) || hasMail(value)) continue;
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") clean[key] = value;
    }
    return JSON.stringify(clean);
  };
  const safeVitals = (said: Record<string, unknown>) => {
    const vitals: Record<string, number> = {};
    for (const key of ["lcp", "cls", "fcp", "ttfb", "fid", "inp"]) {
      const value = said[key];
      if (typeof value === "number" && Number.isFinite(value)) vitals[key] = value;
    }
    return vitals;
  };
  let last: string | undefined;

  /** Null for what isn't to be sent. */
  const kept = (text: unknown) => {
    const said = JSON.parse(String(text)) as Record<string, unknown>;
    const pathname = safePath(location.pathname, true);
    const querystring = safeQuery(pathname, location.search);
    if (said.type === "pageview") {
      const key = pathname + querystring;
      if (key === last) return null;
      last = key;
    } else if (said.type === "custom_event") {
      if (typeof said.event_name !== "string" || !/^[a-z][a-z0-9_]{1,48}$/.test(said.event_name)) return null;
    } else if (said.type !== "outbound" && said.type !== "performance") return null;
    const userId = safeAccount(said.user_id);
    return JSON.stringify({
      type: said.type,
      site_id: siteId,
      hostname: location.hostname,
      pathname,
      querystring,
      page_title: safeTitle(pathname),
      referrer: cameFrom(said.referrer as string),
      ...(userId && { user_id: userId }),
      // The last two are signs of a program instead of a person.
      ...Object.fromEntries(["language", "screenWidth", "screenHeight", "_bs", "_bsm"].map((name) => [name, said[name]])),
      ...(said.type === "performance" && safeVitals(said)),
      ...(said.type === "outbound" && { properties: JSON.stringify({ url: withoutHashOrQuery((JSON.parse(String(said.properties)) as { url: string }).url) }) }),
      ...(said.type === "custom_event" && { event_name: said.event_name, ...(said.properties ? { properties: safeProps(said.properties) } : {}) }),
    });
  };

  const keptIdentify = (text: unknown) => {
    const said = JSON.parse(String(text)) as Record<string, unknown>;
    const userId = safeAccount(said.user_id);
    return userId ? JSON.stringify({ site_id: siteId, user_id: userId }) : null;
  };

  window.fetch = (to, how) => {
    const address = to instanceof Request ? to.url : String(to);
    if (!address.startsWith(counter) || address === `${counter}site/tracking-config/${siteId}`) return send(to, how);
    const body = address === `${counter}track` ? kept(how?.body) : address === `${counter}identify` ? keptIdentify(how?.body) : null;
    return body === null ? Promise.resolve(new Response(null, { status: 204 })) : send(address, { ...how, body });
  };

  // Keep Rybbit out of browser storage so no consent banner is needed.
  const store = Storage.prototype.setItem;
  Storage.prototype.setItem = function (name, value) {
    if (!String(name).startsWith("rybbit-")) store.call(this, name, value);
  };
}

// The browser already ran this inline, before the counter. Keep a second
// copy of the function out of every page's client bundle.
const inline = import.meta.env.SSR ? `(${guard})(${JSON.stringify(COUNTER)},${JSON.stringify(SITE_ID)})` : "";

/** Counts visits with Rybbit, on the real site only. */
export function Visits() {
  const nonce = use(Nonce);
  if (!use(Counted)) return null;
  return (
    <>
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: inline }} />
      <script src={SCRIPT} data-site-id={SITE_ID} defer />
    </>
  );
}
