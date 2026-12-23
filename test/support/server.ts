import type { TestProject } from "vitest/node";
import { connect } from "../../core/db/client.ts";

/** Says once what is missing, instead of every file failing for the same reason. */
export default async function checkServer(project: TestProject): Promise<void> {
  const sql = connect(project.config.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`select 1`;
  } catch (error) {
    if ((error as { code?: string }).code !== "ECONNREFUSED") throw error;
    throw new Error("The database for tests is not running. Start it with: npm run db:test");
  } finally {
    await sql.end();
  }
}
