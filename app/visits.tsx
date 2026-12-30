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
 * whatever is set on Rybbit's server. What somebody looks for stands behind the
 * "?", below /feel and in the title, so none of it goes out. It is sent as text,
 * so it can use nothing from outside of itself.
 */
function guard(counter: string, siteId: string): void {
  const send = window.fetch;
  const withoutSearch = (address: unknown) => String(address ?? "").split(/[?#]/)[0]!;
  const isBelowFeel = (path: string) => /^(?:\/+de)?\/+feel\/+[^/]/i.test(path);
  const withoutWords = (path: string) => (/^\/+(?:de\/+)?(?:shared-list|share\/+list)\//i.test(path) ? "/shared-list" : isBelowFeel(path) ? `${/^\/+de\//i.test(path) ? "/de" : ""}/feel` : path);
  /** Where somebody comes from can be a page of ours as well. */
  const cameFrom = (address: string) => (address.startsWith(location.origin) ? location.origin + withoutWords(address.slice(location.origin.length)) : address);
  let last: string | undefined;

  /** Null for what isn't to be sent. */
  const kept = (text: unknown) => {
    const said = JSON.parse(String(text)) as Record<string, unknown>;
    const pathname = withoutWords(location.pathname);
    if (said.type === "pageview") {
      // Another filter or a new search on the same page is no new visit.
      if (pathname === last) return null;
      last = pathname;
    } else if (said.type !== "outbound") return null;
    const from = [...new URLSearchParams(location.search)].filter(([name]) => name === "ref" || name.startsWith("utm_"));
    const isPlain = document.documentElement.dataset.plain !== undefined && !isBelowFeel(location.pathname) && pathname !== "/shared-list";
    return JSON.stringify({
      type: said.type,
      site_id: siteId,
      hostname: location.hostname,
      pathname,
      querystring: from.length > 0 ? `?${new URLSearchParams(from)}` : "",
      page_title: isPlain ? document.title : "GoodPlay",
      referrer: cameFrom(withoutSearch(said.referrer)),
      // The last two are signs of a program instead of a person.
      ...Object.fromEntries(["language", "screenWidth", "screenHeight", "_bs", "_bsm"].map((name) => [name, said[name]])),
      ...(said.type === "outbound" && { properties: JSON.stringify({ url: withoutSearch((JSON.parse(String(said.properties)) as { url: string }).url) }) }),
    });
  };

  window.fetch = (to, how) => {
    const address = to instanceof Request ? to.url : String(to);
    if (!address.startsWith(counter) || address === `${counter}site/tracking-config/${siteId}`) return send(to, how);
    const body = address === `${counter}track` ? kept(how?.body) : null;
    return body === null ? Promise.resolve(new Response(null, { status: 204 })) : send(address, { ...how, body });
  };

  // It would number each browser, for something that is turned off.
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
