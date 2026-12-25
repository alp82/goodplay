import { Link, useRouteLoaderData } from "react-router";
import { entryOf, sourceIds } from "../../core/sources.ts";
import type { loader } from "../root.tsx";
import "../credits.css";

/** The links of the footer in one small row, where a page has all of the window or never ends. Without a planet the footer itself is there. */
export function Credits() {
  const hasOwner = useRouteLoaderData<typeof loader>("root")?.hasOwner ?? false;
  return (
    <footer className="credits">
      {sourceIds.map(entryOf).map(({ title, creditedAs = title, url }) => <a key={url} href={url}>{creditedAs}</a>)}
      <b aria-hidden="true" />
      <Link to="/about"><span className="long">How the </span><i>score</i><span className="long"> works</span></Link>
      {hasOwner && <Link to="/privacy">Contact<span className="long"> and privacy</span></Link>}
    </footer>
  );
}
