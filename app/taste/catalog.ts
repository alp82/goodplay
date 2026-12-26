/** Fixed for the life of this document. An old tab cannot write into another catalog's list. */
export const catalog = typeof document === "undefined" ? "" : document.documentElement.dataset.catalog ?? "unavailable";
export const catalogKey = (key: string) => catalog ? `${key}.${catalog}` : key;
