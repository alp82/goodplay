import { databaseUrl, loadEnv } from "../core/config.ts";
import { connect } from "../core/db/client.ts";
import { formatAiCost, readDailyAiCost } from "../core/fingerprint/calls.ts";

loadEnv();

const args = process.argv.slice(2);
const daysArg = args.find((arg) => arg.startsWith("--days="));
const days = daysArg ? Math.max(1, Math.min(365, Number(daysArg.slice(7)) || 30)) : 30;
const asJson = args.includes("--json");

const sql = connect(databaseUrl(), { max: 1 });
try {
  const rows = await readDailyAiCost(sql, { days });
  if (asJson) console.log(JSON.stringify(rows, null, 2));
  else console.log(formatAiCost(rows));
} finally {
  await sql.end({ timeout: 5 });
}
