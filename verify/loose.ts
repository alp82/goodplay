import type { Reporter } from "vitest/node";

/** Begins a line about an error that belongs to no test. */
export const LOOSE = "outside of any test: ";

/** Says what breaks outside of a test, such as a program that dies or an error that nobody waits for. The other report leaves it out. */
export default class Loose implements Reporter {
  onTestRunEnd: NonNullable<Reporter["onTestRunEnd"]> = (_, errors) => {
    for (const { message, stack, cause } of errors) console.log(LOOSE + JSON.stringify([stack || message, cause && (cause.stack || cause.message)].filter(Boolean).join("\n")));
  };
}
