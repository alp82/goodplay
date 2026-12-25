import { isFindable } from "../../core/catalog/findable.ts";
import type { GamePage } from "../../core/catalog/game.ts";
import { gamePath } from "../../core/catalog/names.ts";
import { wholeScore } from "../../core/scoring/words.ts";
import { useMadeUp } from "./made-up.ts";
import { PageHead } from "./page-head";

/** As much as search engines show. */
const LONGEST = 160;

/** What everybody thinks of the game, and what it is about. A made-up score stays on the page, where a sign beside it says so. */
function describe({ critics, players, summary }: GamePage["game"], madeUp: boolean): string | undefined {
  const scores = madeUp ? [] : [critics !== null && `Critics: ${wholeScore(critics)} of 100.`, players !== null && `Players: ${wholeScore(players)} of 100.`];
  const all = [...scores, summary].filter(Boolean).join(" ");
  return (all.length > LONGEST ? `${all.slice(0, all.lastIndexOf(" ", LONGEST - 2))} …` : all) || undefined;
}

/** What a game's page is called wherever somebody finds or shares it. */
export function GameHead({ game }: { game: GamePage["game"] }) {
  const title = game.releaseYear ? `${game.name} (${game.releaseYear})` : game.name;
  return <PageHead title={title} description={describe(game, useMadeUp())} path={isFindable(game) ? gamePath(game) : null} />;
}
