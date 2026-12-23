import { redirect } from "react-router";
import { readSide } from "../../core/catalog/query.ts";
import { guessPath } from "../feel/rounds.ts";
import type { Route } from "./+types/draw";

/** Three cards were drawn here once. The game with cards has taken their place. */
export function loader({ url }: Route.LoaderArgs) {
  return redirect(guessPath(readSide(url.searchParams)), 301);
}
