/** A tab keeps its catalog. During an outage use the last one this browser saw.
 * The original catalog has an empty suffix so older tabs write to the same keys. */
function here(): string {
  if (typeof document === "undefined") return "";
  const stamp = document.documentElement.dataset.catalog;
  const known = stamp !== undefined && stamp !== "unavailable";
  try {
    if (!known) return localStorage.getItem("goodplay.catalog") ?? "";
    localStorage.setItem("goodplay.catalog", stamp);
  } catch {
    // A private window can still keep the list in memory.
  }
  return known ? stamp : "";
}

export const catalog = here();
export const catalogKey = (key: string) => key + catalog;
