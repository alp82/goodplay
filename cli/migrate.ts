import { run } from "./run.ts";

await run(async ({ log }) => log("The database is up to date."), { migrates: true });
