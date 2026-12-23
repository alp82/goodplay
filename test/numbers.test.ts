import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { WIDEST } from "../app/wall/caption.ts";
import { EASE_IN_OUT, EASE_OUT } from "../app/wall/motion.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const numbersIn = (text: string) => (text.replaceAll("_", "").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** The rows of docs/numbers.md, each with the file in the heading above it. */
const rows = read("docs/numbers.md").split(/^### /m).slice(1).flatMap((part) => {
  const file = /^`(.+)`/.exec(part)![1]!;
  return [...part.matchAll(/^\| (`.+?) \| (.+?) \|/gm)].map(([, names, value]) => ({ file, names: names!.match(/(?<=`)\w+(?=`)/g)!, value: value! }));
});

/** What the code says after a name: up to the end of its statement. */
const definitionOf = (code: string, name: string) => new RegExp(String.raw`(?:const [^=;]*\b${name}\b|new ${name}\b)[^;]*;`).exec(code)?.[0];

describe("docs/numbers.md", () => {
  test("has rows to check", () => {
    expect(rows.length).toBeGreaterThan(50);
  });

  test.each(rows)("$file has $names as $value", ({ file, names, value }) => {
    const definitions = names.map((name) => definitionOf(read(file), name));
    expect(definitions).not.toContain(undefined);
    expect(numbersIn(definitions.join(" "))).toEqual(expect.arrayContaining(numbersIn(value)));
  });
});

describe("the styles", () => {
  const variable = (name: string) => new RegExp(`--${name}: ([^;]+);`).exec(read("app/app.css"))![1]!;

  test("move things on the same curves as the scripts", () => {
    expect([variable("ease-out"), variable("ease-in-out")]).toEqual([EASE_OUT, EASE_IN_OUT]);
  });

  test("make a wall as wide as the scripts expect", () => {
    expect(parseInt(variable("widest")) - 2 * parseInt(variable("gutter"))).toBe(WIDEST);
  });
});
