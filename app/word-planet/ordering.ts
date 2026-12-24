import { parentPort, workerData } from "node:worker_threads";
import { databaseUrl } from "../../core/config.ts";
import { connect } from "../../core/db/client.ts";
import { describeFailure } from "../../core/log.ts";
import type { Told } from "../../core/word-planet/index.ts";
import { workOutOrder } from "../../core/word-planet/ordering.ts";

/** A thread that works out the order of the games once and ends. */
const sql = connect(databaseUrl(), { max: 1 });
try {
  const order = await workOutOrder(sql, workerData as Told[]);
  parentPort?.postMessage({ order }, order ? [order.about.buffer as ArrayBuffer, order.best.buffer as ArrayBuffer] : []);
} catch (error) {
  parentPort?.postMessage({ failed: describeFailure(error) });
} finally {
  await sql.end();
}
