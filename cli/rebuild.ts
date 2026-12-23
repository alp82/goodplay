import { rebuildAll } from "../core/rebuild.ts";
import { run } from "./run.ts";

await run(async ({ sql, signal, log }) => {
  await rebuildAll(sql, { log, signal });
});
