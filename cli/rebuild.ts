import { rebuildAll } from "../core/rebuild.ts";
import { run } from "./run.ts";

await run(({ sql, log }) => rebuildAll(sql, { log }));
