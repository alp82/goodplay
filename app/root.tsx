import type { ReactNode } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  NavLink,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useNavigation,
  useRouteLoaderData,
} from "react-router";
import { withSide } from "../core/catalog/query.ts";
import { homeAddress, readOwner } from "../core/config.ts";
import type { Route } from "./+types/root";
import { accountsFor, hasSession } from "./account/accounts.server";
import { useSignedIn, useSync } from "./account/keep.ts";
import { Arrival } from "./components/arrival";
import { Controller } from "./components/controller";
import { EmptySpot } from "./components/empty-spot";
import { Icon, Mark } from "./components/icons";
import { SearchForm } from "./components/search-form";
import { useSide } from "./components/side";
import { TasteLayer } from "./components/taste/layer";
import { inTurn } from "./crowd.server";
import { isMadeUp } from "./database.server";
import mark from "./mark.svg?url";
import share from "./share.png?url";
import font from "./fonts/mona-sans-latin.woff2?url";
import "./app.css";
import "./taste.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: mark },
  { rel: "preload", as: "font", type: "font/woff2", href: font, crossOrigin: "anonymous" },
];

export const middleware: Route.MiddlewareFunction[] = [({ request }, next) => inTurn(request, next)];

/** Whether somebody is signed in follows from their cookie alone here, so that no page waits for it. What is theirs is checked where it is asked for. */
export async function loader({ request }: Route.LoaderArgs) {
  const hasAccounts = accountsFor(request) !== null;
  return { madeUp: (await isMadeUp()) === "made-up", hasAccounts, signedIn: hasAccounts && hasSession(request), home: homeAddress(), hasOwner: readOwner() !== null };
}

/** Whether everything on the page is invented. Scores say so wherever they appear. */
export function useMadeUp(): boolean {
  return useRouteLoaderData<typeof loader>("root")?.madeUp ?? false;
}

export function Layout({ children }: { children: ReactNode }) {
  const madeUp = useMadeUp();
  const page = useRouteLoaderData<typeof loader>("root");
  /** The riddle is a part of finding by feel, and its way back. */
  const guesses = useLocation().pathname === "/which-game";
  const loading = useNavigation().state !== "idle";
  const side = useSide();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#17111f" />
        <meta property="og:site_name" content="Goodplay" />
        <meta property="og:type" content="website" />
        {/* One picture of our own for all pages. Covers aren't ours to pass on. */}
        {page?.home && <meta property="og:image" content={page.home + share} />}
        <meta name="twitter:card" content="summary_large_image" />
        <Meta />
        <Links />
      </head>
      <body data-loading={loading || undefined}>
        <a href="#content" className="skip">
          Skip to the content
        </a>
        {madeUp && (
          <p className="made-up-notice" role="note">
            Made-up data for testing. None of these games or scores are real.
          </p>
        )}
        <header className="site-header">
          <Link to={withSide("/", side)} className="site-name">
            <Mark />
            Goodplay
          </Link>
          <nav aria-label="Main">
            <NavLink to={withSide("/for-you", side)} className="nav-you">
              For you
            </NavLink>
            <NavLink to={withSide("/feel", side)} className={guesses ? "here" : ""}>
              <span className="long">Find by feel</span>
              <span className="short">By feel</span>
            </NavLink>
            <NavLink to={withSide("/games", side)}>
              <span className="long">All games</span>
              <span className="short">Games</span>
            </NavLink>
            {/* On a phone there is no room for it. The footer has it too. */}
            <NavLink to="/about" className="long">
              How the score works
            </NavLink>
          </nav>
          <SearchForm />
          <Door />
        </header>
        {children}
        <footer className="site-footer">
          <p>
            Game data from <a href="https://www.igdb.com/">IGDB.com</a>. Steam review totals from{" "}
            <a href="https://store.steampowered.com/">Steam</a>. Some critics from{" "}
            <a href="https://en.wikipedia.org/">Wikipedia</a>. Awards, some critics, names and links from <a href="https://www.wikidata.org/">Wikidata</a>. Goodplay is not affiliated with or endorsed by any of them.{" "}
            <Link to="/about">How the score works</Link> and <Link to="/about#sources">where it comes from</Link>
          </p>
          {page?.hasOwner && (
            <p>
              <Link to="/privacy">Contact and privacy</Link>
            </p>
          )}
        </footer>
        <Arrival />
        <Controller />
        <TasteLayer />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/** The way in, or to one's account. */
function Door() {
  const page = useRouteLoaderData<typeof loader>("root");
  const { pathname, search } = useLocation();
  const signedIn = useSignedIn(page);
  if (!page?.hasAccounts) return null;
  if (signedIn) {
    return (
      <NavLink to="/account" className="door" aria-label="Your account">
        <Icon name="person" />
      </NavLink>
    );
  }
  // Whoever signs in goes on where they were.
  const to = pathname.startsWith("/sign-") ? search : pathname === "/" ? "" : `?${new URLSearchParams({ to: `${pathname}${search}` })}`;
  return (
    <NavLink to={`/sign-in${to}`} className="door door-in">
      Sign in
    </NavLink>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  useSync(loaderData);
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const busy = isRouteErrorResponse(error) && [429, 503].includes(error.status);
  const { pathname, search } = useLocation();
  return (
    <main id="content">
      <title>{missing ? "Not found - Goodplay" : busy ? "Too busy right now - Goodplay" : "Something went wrong - Goodplay"}</title>
      <EmptySpot>
        <h1>{missing ? "We don't know this page" : busy ? "Goodplay is too busy right now" : "Something went wrong"}</h1>
        <p>
          {missing
            ? "The game may have been removed, or the address has a typo."
            : "The page could not be loaded. Try again in a moment."}
        </p>
        <p>
          {missing ? (
            <Link to="/games" className="button">
              Search all games
            </Link>
          ) : (
            // A plain link loads everything anew, also when the scripts are what failed.
            <a href={pathname + search} className="button">
              Try again
            </a>
          )}
        </p>
      </EmptySpot>
      {import.meta.env.DEV && error instanceof Error && <pre>{error.stack}</pre>}
    </main>
  );
}
