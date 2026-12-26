import type { Queryable } from "../db/client.ts";
import { SCALE, steps } from "./scale.ts";

const positive = (text: string, max: number) => /^\d+(\.\d+)?$/.test(text) && Number(text) > 0 && Number(text) <= max;

/** One row, including its position in the batch. Unknown numbers are never zero. */
export function parseAnswer(raw: string) {
  const [id, knows, ...fields] = raw.trim().split(/\s+/);
  if (!id || !/^\d+$/.test(id) || !knows || !["W", "P", "B"].includes(knows)) return null;
  if (knows === "B" && fields.length === 0) fields.push(...Array<string>(13).fill("?"));
  if (fields.length !== 13 || (knows === "B" && fields.some((v) => v !== "?"))) return null;
  if (!validFields(fields)) return null;
  const value = (j: number) => (fields[j] === "?" ? null : Number(fields[j]));
  const flag = (j: number) => (fields[j] === "?" ? null : fields[j] === "Y");
  for (let j = 0; j < 3; j++) {
    const a = value(j),
      b = value(j + 3);
    if (a !== null && b !== null && a > b) return null;
  }
  return {
    id: Number(id),
    answer: {
      raw,
      knows: knows === "W" ? "well" : knows === "P" ? "partly" : "barely",
      just_graphics: value(0),
      just_processor: value(1),
      just_memory: value(2),
      comfortable_graphics: value(3),
      comfortable_processor: value(4),
      comfortable_memory: value(5),
      ssd: flag(7),
      vr: flag(8),
    },
  };
}

export function record(igdb: number, raw: string, model: string, written = new Date()) {
  const parsed = parseAnswer(raw);
  if (!parsed || !Number.isSafeInteger(igdb) || igdb <= 0 || !model || !Number.isFinite(written.getTime())) throw new Error("Invalid computer answer");
  return { igdb_id: igdb, scale: SCALE, model, written_at: written, ...parsed.answer };
}

export async function save(sql: Queryable, rows: ReturnType<typeof record>[]) {
  if (!rows.length) return 0;
  const inserted = await sql`insert into computer_needs ${sql(rows)} on conflict do nothing`;
  return inserted.count;
}

function validFields(fields: string[]) {
  for (const [j, v] of fields.entries()) {
    if (v === "?") continue;
    if (j >= 6 && j <= 8) {
      if (v !== "Y" && v !== "N") return false;
    } else if (j < 6 && j % 3 !== 2) {
      if (!/^\d+$/.test(v) || !positive(v, steps.length)) return false;
    } else if (!positive(v, j < 6 ? 256 : 16384)) return false;
  }
  return true;
}
