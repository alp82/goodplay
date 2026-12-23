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
import { readOrigin } from "../core/igdb/store.ts";
import type { Route } from "./+types/root";
import { Arrival } from "./components/arrival";
import { Controller } from "./components/controller";
import { EmptySpot } from "./components/empty-spot";
import { Mark } from "./components/icons";
import { SearchForm } from "./components/search-form";
import { useSide } from "./components/side";
import { TasteLayer } from "./components/taste/layer";
import { sql } from "./database.server";
import mark from "./mark.svg?url";
import font from "./fonts/mona-sans-latin.woff2?url";
import "./app.css";
import "./taste.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/svg+xml", href: mark },
  { rel: "preload", as: "font", type: "font/woff2", href: font, crossOrigin: "anonymous" },
  { rel: "preconnect", href: "https://images.igdb.com" },
];

export async function loader() {
  return { madeUp: (await readOrigin(sql)) === "made-up" };
}

/** Whether everything on the page is invented. Scores say so wherever they appear. */
export function useMadeUp(): boolean {
  return useRouteLoaderData<typeof loader>("root")?.madeUp ?? false;
}

export function Layout({ children }: { children: ReactNode }) {
  const madeUp = useMadeUp();
  const loading = useNavigation().state !== "idle";
  const side = useSide();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#17111f" />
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
            <NavLink to={withSide("/feel", side)}>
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
        </header>
        {children}
        <footer className="site-footer">
          <p>
            Game data from <a href="https://www.igdb.com/">IGDB.com</a>. Steam review totals from{" "}
            <a href="https://store.steampowered.com/">Steam</a>. Some names and links from{" "}
            <a href="https://www.wikidata.org/">Wikidata</a>. Goodplay is not affiliated with or endorsed by any of them.{" "}
            <Link to="/about">How the score works</Link> and <Link to="/about#sources">where it comes from</Link>
          </p>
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

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const busy = isRouteErrorResponse(error) && error.status === 503;
  const { pathname, search } = useLocation();
  return (
    <main id="content">
      <title>{missing ? "Not found - Goodplay" : busy ? "Too many at once - Goodplay" : "Something went wrong - Goodplay"}</title>
      <EmptySpot>
        <h1>{missing ? "We don't know this page" : busy ? "Too many people are searching" : "Something went wrong"}</h1>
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
