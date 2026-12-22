import type { ReactNode } from "react";
import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import { readOrigin } from "../core/igdb/store.ts";
import type { Route } from "./+types/root";
import { sql } from "./database.server";
import "./app.css";

export async function loader() {
  return { madeUp: (await readOrigin(sql)) === "made-up" };
}

/** Whether everything on the page is invented. Scores say so wherever they appear. */
export function useMadeUp(): boolean {
  return useRouteLoaderData<typeof loader>("root")?.madeUp ?? false;
}

export function Layout({ children }: { children: ReactNode }) {
  const madeUp = useMadeUp();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {madeUp && (
          <p className="made-up-notice" role="note">
            Made-up data for testing. None of these games or scores are real.
          </p>
        )}
        <header className="site-header">
          <Link to="/" className="site-name">
            Goodplay
          </Link>
          <nav aria-label="Main">
            <Link to="/games">All games</Link>
            <Link to="/about">How the score works</Link>
          </nav>
        </header>
        {children}
        <footer className="site-footer">
          <p>
            Game data from <a href="https://www.igdb.com/">IGDB.com</a>. Steam review totals from{" "}
            <a href="https://store.steampowered.com/">Steam</a>. Goodplay is not affiliated with or endorsed by either.{" "}
            <Link to="/about#sources">About our sources</Link>
          </p>
        </footer>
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
  return (
    <main>
      <title>{missing ? "Not found - Goodplay" : "Something went wrong - Goodplay"}</title>
      <h1>{missing ? "We don't know this page" : "Something went wrong"}</h1>
      <p>
        {missing
          ? "The game may have been removed, or the address has a typo."
          : "The page could not be loaded. Try again in a moment."}
      </p>
      <p>
        <Link to="/games">Search all games</Link>
      </p>
      {import.meta.env.DEV && error instanceof Error && <pre>{error.stack}</pre>}
    </main>
  );
}
