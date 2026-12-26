import type { Table } from "./table.ts";

interface Left {
  table: Table;
  row: Table;
  /** What lay on the shelf of loved games when it was opened. Null while it is closed. */
  opened: number[] | null;
}

/** Everything a tab remembers for the way back from a game. A new
 * sign-in gets a fresh copy. Late answers still belong to the old one. */
class Memory {
  left: Left | null = null;
  wasStarting = false;
  readonly known = new Map<string, unknown>();

  leave(table: Left) {
    this.left = table;
  }
}

export let remembered = new Memory();
export const forget = () => void (remembered = new Memory());
