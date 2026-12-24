import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import { ANEW } from "../feel/anew.ts";
import { HOME } from "../feel/path.ts";
import { useSide } from "./side";

interface Props {
  className?: string;
  "aria-current"?: "page" | "true" | undefined;
  children: ReactNode;
}

/** Leads to the start page as whoever comes sees it first, also from anywhere on that page. */
export function HomeLink(props: Props) {
  // There the list goes down in one movement with the planet.
  const isThere = useLocation().pathname === HOME;
  return <Link to={withSide(HOME, useSide())} state={ANEW} preventScrollReset={isThere} {...props} />;
}
