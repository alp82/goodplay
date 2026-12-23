import { atLeast, linesIn, type Rule } from "../guard.ts";

/** What a test gives to a program that it starts. */
const GIVES = /\benv(?::| =) \{/;
const HANDS_ON = /\benv(?::| =) \{ \.\.\.process\.env\b/;
/** It plays a computer with keys of its own, to see that none gets through. */
const ON_PURPOSE = "test/own-settings.test.ts";

export const ownSettings: Rule[] = [
  {
    says: "A program that a test starts gets the settings of the tests, and so never a real key",
    mend: "Begin with `env: { ...process.env, … }`. What test/support/server.ts set to nothing is missing otherwise, and the program reads it from .env.",
    find: () => atLeast(4, "programs with settings", linesIn(/^test\/.*\.ts$/).filter(({ text }) => GIVES.test(text)))
      .filter(({ file, text }) => file !== ON_PURPOSE && !HANDS_ON.test(text)).map(({ at, text }) => `${at} says ${text.trim().slice(0, 80)}`),
  },
];
