/** How far one cover of a wall is from the next, in covers. */
export const GAP = 0.075;
/** How wide the open tower is, in covers. */
export const FIVE = 5;
/** With fewer games a moon doesn't show any above and below its three rows, and neither does a wall. */
export const MANY = 34;

/** The page's head, and how much room moons take below it. */
export const [HEAD, SHELF] = [76, 104];
/** Where what stands in the head ends on a computer. Its type grows with the window, as `--head-type` says. */
export const headOf = (wide: number): number => 20 + 2.875 * Math.min(21, Math.max(16, 16 + (wide - 1300) * 0.004));

/** How high the tallest sign of a group is without the light around it, in its own pixels. */
export const SIGN = 84;
/** How large a sign's pixel is at least: no smaller than one of the page, and as `sheets.ts` draws it on this screen. */
export const leastCell = (ratio: number): number => Math.max(1, Math.round(ratio * 2) / 2) / ratio;
