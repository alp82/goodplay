/** The ways in that somebody else vouches for. Pages show them too, so this file needs nothing of the server. */
export const OUTSIDE_WAYS = ["google", "steam", "discord"] as const;
export type OutsideWay = (typeof OUTSIDE_WAYS)[number];
