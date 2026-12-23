import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

/** Starts one site for all tests of a run, and gives what ends it. Everything about it is in site.ts. */
export default async function start(): Promise<() => Promise<void>> {
  // In a group of its own, so that Ctrl+C or a kill reaches the run and the site can still clear away.
  const site = spawn(process.execPath, ["test/browser/support/site.ts"], { detached: true, stdio: ["pipe", "pipe", "inherit"] });
  const gone = new Promise<never>((_, reject) => site.once("exit", () => reject(new Error("There is no site to look at. Above stands why."))));
  gone.catch(() => {});
  const [line] = await Promise.race([gone, new Promise<[string]>((resolve) => createInterface(site.stdout).once("line", (text) => resolve([text])))]);
  process.env.GOODPLAY_SITE = (JSON.parse(line) as { address: string }).address;
  return () => new Promise((resolve) => {
    site.once("exit", () => resolve());
    site.stdin.end();
  });
}
