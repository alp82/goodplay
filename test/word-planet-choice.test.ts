import { expect, test } from "vitest";
import type { Book, Told } from "../app/word-planet/book.ts";
import { choices } from "../app/word-planet/choice.ts";

test("only the last press on the active planet opens its game", async () => {
  const wait = Promise.withResolvers<Told>();
  const book = { told: (game: number) => game === 2 ? { id: 2 } : undefined, name: () => wait.promise };
  const opened: number[] = [];
  const choice = choices(book as unknown as Book, (game) => opened.push(game.id));
  const press = (game: number) => choice.open({ game, x: 0, y: 0, w: 75 });
  const slow = press(1);
  void press(2);
  expect(opened).toEqual([2]);
  const before = press(3);
  choice.cancel();
  const behind = press(4);
  choice.sleep(true);
  void press(2);
  choice.sleep(false);
  wait.resolve({ id: 1 } as Told);
  await Promise.all([slow, before, behind]);
  expect(opened).toEqual([2]);
  void press(2);
  expect(opened).toEqual([2, 2]);
});
