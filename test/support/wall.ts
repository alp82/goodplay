/** The games on a page's walls, by their number in the order they hang. */
export const hungIn = (html: string): number[] => [...html.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
