import { Link, useRouteLoaderData } from "react-router";
import { Ours, Sources } from "./end-links";
import { OtherLanguage } from "./languages";
import type { loader } from "../root.tsx";
import "../credits.css";
import * as say from "../texts/frame.tsx";

const long = (text: string) => <span className="long">{text}</span>;

/** The links of the footer in one small row, where a page has all of the window or never ends. Without a planet the footer itself is there. */
export function Credits() {
  const hasOwner = useRouteLoaderData<typeof loader>("root")?.hasOwner ?? false;
  return (
    <footer className="credits">
      <Sources />
      <Link to="/about">{say.scoreShort(long)}</Link>
      {hasOwner && <Link to="/privacy">{say.contactShort(long)}</Link>}
      <OtherLanguage />
      <Ours />
    </footer>
  );
}
