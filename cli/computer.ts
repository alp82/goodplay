import { writeComputerBackup, restoreComputer } from "../core/computer/backup.ts";
import { writeNeeds } from "../core/computer/write.ts";
import { readFlags, run, wholeNumber } from "./run.ts";
const flags = readFlags(["account", "calls", "limit", "stop-at", "max-tokens"]);
await run(async (context) => {
  const [command, path] = process.argv.slice(2).filter((s) => !s.startsWith("--"));
  if (command === "backup" || command === "restore") {
    if (!path) throw new Error("Give a file name");
    const result = command === "backup" ? await writeComputerBackup(context.sql, path, new Date()) : await restoreComputer(context.sql, path);
    context.log(JSON.stringify(result));
    return;
  }
  if (command !== "write") throw new Error("Use computer write, backup or restore");
  const account = flags.account ?? process.env.CLAUDE_CONFIG_DIR;
  if (!account) throw new Error("Name the account folder with --account");
  const calls = wholeNumber("calls", flags.calls) ?? 1;
  if (calls > 10) throw new Error("At most ten calls together");
  const n = await writeNeeds({
    ...context,
    account,
    calls,
    limit: wholeNumber("limit", flags.limit),
    stopAt: wholeNumber("stop-at", flags["stop-at"]),
    maxTokens: wholeNumber("max-tokens", flags["max-tokens"]),
  });
  context.log(`${n} games written.`);
});
