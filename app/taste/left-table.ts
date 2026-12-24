import type { Table } from "./table.ts";

interface Left {
  table: Table;
  row: Table;
}

/** The start as somebody left it, for when they come back from a game's page. It stands apart, so that signing out doesn't bring the whole start along. */
let left: Left | null = null;
export const leftTable = () => left;
export const leaveTable = (now: Left | null) => void (left = now);
