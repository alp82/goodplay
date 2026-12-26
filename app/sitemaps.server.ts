/** The limits apply to the index too, before compression. */
const MOST_LINKS = 50_000;
const MOST_BYTES = 52_428_800;
export const INDEX = "/sitemap.xml";

const start = (root: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
const end = (root: string) => `</${root}>\n`;

/** Split only between entries, counting the escaped addresses and the wrapper. */
function* documents(home: string, paths: Iterable<string>, index = false) {
  const [root, tag] = index ? ["sitemapindex", "sitemap"] as const : ["urlset", "url"] as const;
  const room = MOST_BYTES - Buffer.byteLength(start(root) + end(root));
  let lines: string[] = [];
  let bytes = 0;
  for (const path of paths) {
    const url = new URL(path, home).href.replaceAll("&", "&amp;");
    const line = `<${tag}><loc>${url}</loc></${tag}>\n`;
    const size = Buffer.byteLength(line);
    if (size > room) throw new Error("One address exceeds the sitemap limit");
    if (lines.length === MOST_LINKS || bytes + size > room) {
      yield start(root) + lines.join("") + end(root);
      lines = [];
      bytes = 0;
    }
    lines.push(line);
    bytes += size;
  }
  if (lines.length) yield start(root) + lines.join("") + end(root);
}

export function sitemaps(home: string, pages: string[], games: string[]) {
  const files = new Map<string, string>();
  for (const [kind, paths] of Object.entries({ pages, games })) {
    let part = 0;
    for (const xml of documents(home, paths)) files.set(`/sitemaps/${kind}-${++part}.xml`, xml);
  }
  const [index, extra] = documents(home, files.keys(), true);
  if (!index || extra) throw new Error("The sitemap needs a single index");
  return files.set(INDEX, index);
}
