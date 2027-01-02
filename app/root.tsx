import { type ReactNode, use, useEffect, useRef } from "react";
import {
  isRouteErrorResponse,
  Link,
  Meta,
  NavLink,
  Scripts,
  ScrollRestoration,
  useLocation,
  useNavigation,
  type ShouldRevalidateFunctionArgs,
  useRouteLoaderData,
} from "react-router";
import { withSide } from "../core/catalog/query.ts";
import { homeAddress, readOwner } from "../core/config.ts";
import type { Route } from "./+types/root";
import { accountsFor, hasSession, isFromHere } from "./account/accounts.server";
import { useSignedIn, useSync } from "./account/keep.ts";
import { CHARTS } from "./charts/address.ts";
import { Pages } from "./back/pages";
import { Styles } from "./back/styles";
import { Arrival } from "./components/arrival";
import { EmptySpot } from "./components/empty-spot";
import { ANEW } from "./components/anew.ts";
import { useLate } from "./components/late.ts";
import { Languages, useHeaderMenu } from "./components/languages";
import { HomeLink } from "./components/home-link";
import { useMadeUp } from "./components/made-up.ts";
import { Icon, Mark } from "./components/icons";
import { HOME, isByFeel } from "./feel/path.ts";
import { PageEnd } from "./components/page-end";
import { SearchForm } from "./components/search-form";
import { useSide } from "./components/side";
import { TasteLayer } from "./components/taste/layer";
import { WaitForController } from "./components/wait-for-controller";
import { limitFor, tooLarge } from "./body.ts";
import { inTurn } from "./crowd.server";
import { isMadeUp, pageCatalog } from "./database.server";
import { Visits } from "./visits.tsx";
import { RequestId } from "./policy.ts";
import { ERRORS_LIVE } from "../core/errors-live.ts";
import { pictureFor } from "./share/answer.server.ts";
import { PictureTags } from "./share/tags.ts";
import mark from "./mark.svg?no-inline";
import font from "./fonts/mona-sans-latin.woff2?url";
import { catalog as initialCatalog, reloadOnce } from "./taste/catalog.ts";
import { listenFirst } from "./own-steps.ts";
import { LANGUAGE, ROOT, withoutRoot } from "../core/language.ts";
import * as say from "./texts/frame.tsx";
import "./app.css";
import "./back/pages.css";
import "./taste.css";
import "./corners/corners.css";

listenFirst();

export const links: Route.LinksFunction = () => [
  // A file of its own, because written into the page it would stand there and in the script, every time.
  { rel: "icon", type: "image/svg+xml", href: mark },
  { rel: "preload", as: "font", type: "font/woff2", href: font, crossOrigin: "anonymous" },
];

/** What only programs and pictures are asked for has no language. The English site answers it for both. */
const HAS_NO_LANGUAGE = /^(robots\.txt|sitemap\.xml|mcp|health|ready|(sitemaps|oauth|\.well-known|pictures|planet)\/.*)$/;

export const middleware: Route.MiddlewareFunction[] = [({ request, pattern }, next) => {
  // The matched pattern also covers .data requests and alternate spellings of a path.
  const route = pattern.replace(/^\//, "");
  if (LANGUAGE !== "en" && HAS_NO_LANGUAGE.test(route)) return new Response(null, { status: 404 });
  if (request.method === "OPTIONS" && (route === "health" || route === "robots.txt")) return inTurn(request, next);
  if (request.method === "GET" || request.method === "HEAD") {
    if (withoutRoot(new URL(request.url).pathname).startsWith("/share/list/")) return inTurn(request, () => pictureFor(request));
    return withoutRoot(new URL(request.url).pathname).startsWith("/share/") ? pictureFor(request) : inTurn(request, next);
  }
  const most = limitFor(route, request.headers);
  if (most === undefined) return new Response(null, { status: 405 });
  if (Number(request.headers.get("content-length")) > most) return tooLarge(most);
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (/^(account|sign-in|sign-up|report-list)(\/|$)/.test(route)) {
    const accounts = accountsFor(request);
    if (!accounts || !isFromHere(request, accounts)) return new Response(null, { status: 403 });
  }
  return inTurn(request, next, most);
}];

/** Whether somebody is signed in follows from their cookie alone here, so that no page waits for it. What is theirs is checked where it is asked for. */
export async function loader({ request, pattern }: Route.LoaderArgs) {
  const [origin, catalog] = await Promise.all([isMadeUp(), pageCatalog()]);
  // Static pages and the catch-all can still answer while the database is away.
  if ((origin === null || catalog === null) && /^\/?(?:$|(?:games|game|top-games|feel|which-game|for-you)(?:\/|$))/.test(pattern)) {
    throw new Response(null, { status: 503 });
  }
  const hasAccounts = accountsFor(request) !== null;
  return { madeUp: origin === null ? null : origin === "made-up", hasAccounts, signedIn: hasAccounts && hasSession(request), home: homeAddress(), hasOwner: readOwner() !== null, catalog };
}

/** The planet asks for another address with each word that somebody opens, and none of this is another one there. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  // Going back from a dialog changes only the fragment, even when offline.
  if (currentUrl.pathname === nextUrl.pathname && currentUrl.search === nextUrl.search && currentUrl.hash !== nextUrl.hash) return false;
  return isByFeel(withoutRoot(currentUrl.pathname)) && isByFeel(withoutRoot(nextUrl.pathname)) ? false : defaultShouldRevalidate;
}

export function Layout({ children }: { children: ReactNode }) {
  const madeUp = useMadeUp();
  const page = useRouteLoaderData<typeof loader>("root");
  const { pathname } = useLocation();
  const loading = useNavigation().state !== "idle";
  return (
    <html lang={LANGUAGE} data-catalog={page?.catalog ?? "unavailable"} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#17111f" />
        <meta property="og:site_name" content="GoodPlay" />
        <meta property="og:type" content="website" />
        {LANGUAGE === "de" && <meta property="og:locale" content="de_DE" />}
        {/* The server adds our composition for a shared link. Covers on their own stay on this site. */}
        {import.meta.env.SSR && <PictureTags />}
        <Visits />
        <Meta />
        <Styles />
      </head>
      <body data-loading={loading || undefined}>
        <a href="#content" className="skip">
          {say.skip}
        </a>
        {madeUp && <aside className="made-up-notice">{say.allMadeUp}</aside>}
        <Header pathname={pathname} />
        {children}
        <PageEnd hasOwner={page?.hasOwner ?? false} />
        <Arrival />
        <WaitForController />
        <TasteLayer />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/** The way to one game, the three places with many, and then what is about the person. It is the same on every page, to the pixel. */
function Header({ pathname }: { pathname: string }) {
  const side = useSide();
  /** The riddle is a part of finding by feel, and its way back. */
  const isHere = isByFeel(pathname) || pathname === "/which-game";
  return (
    <header className="site-header">
      <HomeLink className="site-name">
        <Mark />
        GoodPlay
      </HomeLink>
      <SearchForm />
      <nav aria-label={say.mainMenu}>
        <HomeLink aria-current={isHere ? (pathname === HOME ? "page" : "true") : undefined}>{say.byFeel}</HomeLink>
        <NavLink to={withSide("/games", side)} state={ANEW}>{say.allGames}</NavLink>
        <NavLink to={withSide(CHARTS.base, side)}>{say.topGames}</NavLink>
        <NavLink to={withSide("/for-you", side)} className="nav-you">{say.forYou}</NavLink>
      </nav>
      <Languages />
      <Door />
    </header>
  );
}

/** The way in, or to one's account. */
function Door() {
  const page = useRouteLoaderData<typeof loader>("root");
  const { pathname, search } = useLocation();
  const signedIn = useSignedIn(page);
  const menu = useHeaderMenu();
  const account = signedIn ? say.yourAccount : say.signIn;
  // Whoever signs in goes on where they were.
  const to = pathname.startsWith("/sign-") ? search : pathname === "/" ? "" : `?${new URLSearchParams({ to: `${pathname}${search}` })}`;
  if (page && !page.hasAccounts) {
    return <NavLink to="/lists" state={{mine:true}} className="door" aria-label={say.myLists} title={say.myLists}><Icon name="cards" /></NavLink>;
  }
  return (
    <details ref={menu} className="drop">
      <summary className={signedIn ? "door door-own" : "door"} aria-label={account} aria-description={say.myLists} title={account} />
      <ul>
        <li><NavLink to="/lists" state={{mine:true}}>{say.myLists}</NavLink></li>
        <li><NavLink to={signedIn ? "/account" : `/sign-in${to}`}>{account}</NavLink></li>
      </ul>
    </details>
  );
}

/** Comes only where errors are sent. What goes wrong with it is nobody's trouble. */
function withErrors(then: (errors: typeof import("./browser-errors.ts")) => void): void {
  if (ERRORS_LIVE || "goodplayErrorsUrl" in window) void import("./browser-errors.ts").then(then).catch(() => {});
}

export default function App({ loaderData }: Route.ComponentProps) {
  const { catalog } = loaderData;
  const changed = typeof catalog === "string" && initialCatalog !== catalog;
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (changed) reloadOnce(catalog);
  }, [changed, catalog]);
  useEffect(() => withErrors((errors) => errors.noteNavigation(pathname + search)), [pathname, search]);
  useSync(changed ? undefined : loaderData);
  return <Pages />;
}

const savedHere = () => import("./components/taste/saved-here");

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const what = missing ? "missing" : isRouteErrorResponse(error) && [429, 503].includes(error.status) ? "busy" : "failed";
  const { pathname, search } = useLocation();
  const rid = use(RequestId);
  const number = useRef<HTMLParagraphElement>(null);
  const { Part: SavedHere, bring } = useLate(savedHere);
  useEffect(() => {
    if (!missing && pathname === "/for-you") void bring();
  }, [missing, pathname, bring]);
  useEffect(() => {
    // That too much is asked is no error, and the server says itself when it is down.
    if (what === "failed") withErrors((errors) => errors.reportPage(error, number.current));
  }, [what, error]);
  return (
    <main id="content">
      <title>{say.wrongTitles[what]}</title>
      <EmptySpot>
        <h1>{say.wrong[what]}</h1>
        <p>
          {missing ? say.missingWhy : say.failedWhy}
        </p>
        {/* Only the server knows it. The browser leaves what came with the page. */}
        {!missing && <p ref={number} suppressHydrationWarning>{rid ? say.errorNumber(rid) : ""}</p>}
        <p>
          {missing ? (
            <Link to="/games" className="button">
              {say.searchAll}
            </Link>
          ) : (
            // A plain link loads everything anew, also when the scripts are what failed.
            <a href={ROOT + pathname + search} className="button">
              {say.tryAgain}
            </a>
          )}
        </p>
      </EmptySpot>
      {SavedHere && pathname === "/for-you" && <SavedHere />}
      {import.meta.env.DEV && error instanceof Error && <pre>{error.stack}</pre>}
    </main>
  );
}
