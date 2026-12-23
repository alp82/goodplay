import { connect } from "../../core/db/client.ts";
import { runUpkeep } from "../../core/upkeep/run.ts";
import { madeUpSources, type SourceUrls } from "./sources.ts";

/** A run of upkeep in a process of its own, so that a test can kill it as a power cut would. */
const { url, urls, backups, time } = JSON.parse(process.argv[2]!) as { url: string; urls: SourceUrls; backups: string; time: string };
const sql = connect(url, { max: 4 });
const report = await runUpkeep({ sql, sources: madeUpSources(urls), backups: [backups], now: () => new Date(time) });
console.log(report.state);
await sql.end();
process.exit(0);
