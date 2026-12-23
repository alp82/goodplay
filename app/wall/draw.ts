/** How many covers run past before one stays. */
const PASSING = 13;
/** With fewer the same ones would come round too often. */
const ENOUGH_READY = 3;

/**
 * Random covers to run past, never the same twice in a row, and at the end the
 * one that stays. That can be any game, but not the last pick again. The others
 * only pass, so they are ones there is something to see of. While a slow line
 * has brought too few of them, the pick comes alone.
 */
export function drawCovers<Game extends { id: number }>(games: Game[], isReady: (game: Game) => boolean, last?: Game): Game[] {
  const pick = anyBut(games.length > 2 ? last : undefined, games);
  const ready = games.filter(isReady);
  if (ready.length < Math.min(ENOUGH_READY, games.length)) return [pick];
  const covers = [pick];
  while (covers.length <= PASSING) covers.unshift(anyBut(covers[0], ready));
  // It starts from the cover that is on show.
  return last && covers[0]!.id !== last.id ? [last, ...covers] : covers;
}

function anyBut<Game extends { id: number }>(not: Game | undefined, games: Game[]): Game {
  const from = games.filter((game) => game.id !== not?.id);
  return from[Math.floor(Math.random() * from.length)]!;
}
