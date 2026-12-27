import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { whyNoWebKit } from "./webkit.ts";

/** Where a run finds its site. */
export interface Site {
  address: string;
  /** The same site with the German pages below /de. */
  german: string;
  /** The same site with so many games that they make a planet. */
  planet: string;
  /** Has the mails that the site sent. */
  mails: string;
  /** Where the browser's files of the build are, one folder for each language. */
  files: string[];
}
/** Says which network a visitor comes from, so that all tests together don't look like one person who tries too often. */
export const NETWORK = "x-made-up-network";

/** Starts one site for all tests of a run, and gives what ends it. Everything about it is in site.ts. */
export default async function start(): Promise<() => Promise<void>> {
  // In a group of its own, so that Ctrl+C or a kill reaches the run and the site can still clear away.
  const site = spawn(process.execPath, ["test/browser/support/site.ts"], { detached: true, stdio: ["pipe", "pipe", "inherit"] });
  const gone = new Promise<never>((_, reject) => site.once("exit", () => reject(new Error("There is no site to look at. Above stands why."))));
  gone.catch(() => {});
  const said = new Promise<string>((resolve) => createInterface(site.stdout).once("line", resolve));
  const [line, trouble] = await Promise.all([Promise.race([gone, said]), whyNoWebKit()]);
  if (trouble) process.env.GOODPLAY_NO_WEBKIT = trouble;
  process.env.GOODPLAY_SITE = line;
  return () => new Promise((resolve) => {
    site.once("exit", () => resolve());
    site.stdin.end();
  });
}
