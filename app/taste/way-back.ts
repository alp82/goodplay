/**
 * What somebody asked before they were sent to `/for-you` to name games they
 * love: whether a game is for them, or a search for their taste. It lies in the
 * history and not in the address, so a link to that page is the same for everybody.
 */
export interface CameFrom {
  back: { to: string; says: string };
}

export const cameFrom = (state: unknown): CameFrom["back"] | null => (state as CameFrom | null)?.back ?? null;
