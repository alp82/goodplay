import type { Database } from "../../core/db/client.ts";
import { SHELF } from "../components/account/shelf";
import { firstTable } from "../taste/answers.server.ts";

/** Games that most people know, for somebody who hasn't said anything about any yet. */
export const coversFor = async (sql: Database) => (await firstTable(sql, SHELF)).map(({ id, name, coverImageId }) => ({ id, name, coverImageId }));
