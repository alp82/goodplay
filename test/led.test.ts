import { expect, test } from "vitest";
import { Led } from "../app/word-planet/led.ts";

const after = (...addresses: string[]): Led => {
  const led = new Led();
  for (const to of addresses) led.leads(to);
  return led;
};

test("the planet knows an address that it has led to, once", () => {
  const led = after("/feel/calm");
  expect(led.last).toBe("/feel/calm");
  expect(led.shows("/feel/calm")).toBe(true);
  expect(led.last).toBeNull();
  expect(led.shows("/feel/calm")).toBe(false);
});

test("a word whose address comes only after somebody has turned on doesn't open again", () => {
  const led = after("/feel/calm", "/");
  expect(led.shows("/feel/calm")).toBe(true);
  expect(led.shows("/")).toBe(true);
});

test("what was taken back before the page showed it is forgotten, and a link leads there", () => {
  const led = after("/feel/calm", "/");
  led.rests("/");
  expect(led.shows("/feel/calm")).toBe(false);
});

test("while the next address is on its way nothing is forgotten", () => {
  const led = after("/feel/calm", "/");
  led.rests("/feel/calm");
  expect(led.last).toBe("/");
});

test("whoever goes somewhere else ends what the planet had asked for", () => {
  const led = after("/feel/calm");
  expect(led.shows("/feel/farming")).toBe(false);
  expect(led.shows("/feel/calm")).toBe(false);
});

test("whoever comes back to what the page still shows has overruled the planet, and a later step there is their own", () => {
  const led = after("/");
  led.forgets();
  expect(led.last).toBeNull();
  expect(led.shows("/")).toBe(false);
});
