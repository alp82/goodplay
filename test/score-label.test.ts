import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { Sides } from "../app/components/score.tsx";

vi.mock("../app/components/made-up.ts", () => ({ useMadeUp: () => true }));

test("the picker's live words label the other side when there is no ring", () => {
  const game = { critics: null, players: 72, combined: null, scoreState: "players-only" as const };
  const words = renderToStaticMarkup(createElement(Sides, { game, side: "critics" }));
  expect(words).toContain('Players 72 <small class="made-up">made up</small>');
});
