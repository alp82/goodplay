import { recreateDatabase } from "../../core/db/client.ts";
import { newName } from "./leftovers.ts";

/** Stands in for a test run: makes its database, says the name and goes on until it is killed. */
const name = newName();
await recreateDatabase(process.argv[2]!, name);
console.log(name);
setInterval(() => {}, 60_000);
