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

/** During a release the next answer may still come from the old site. */
export function reloadOnce(stamp: string) {
  const key = `goodplay.reload:${stamp};`;
  if (window.name.includes(key)) return;
  let saved = false;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    saved = sessionStorage.getItem(key) === "1";
  } catch {
    // A private window may refuse storage outright or silently drop writes.
  }
  // The tab name also survives a reload. Only the public catalog stamp goes here.
  if (!saved) window.name += key;
  if (saved || window.name.includes(key)) location.reload();
}
