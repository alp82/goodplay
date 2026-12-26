import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { GAME_KINDS, type MadeUpItem } from "./wikidata.ts";

export interface FakeWikidata {
  apiUrl: string;
  /** Every question, in order, with the name the program gave itself. */
  asked: { query: string; userAgent: string | undefined }[];
  /** Called before each answer. A returned status is sent instead. */
  interfere: ((query: string) => { status: number; headers?: Record<string, string> } | "break off" | undefined) | null;
  close(): Promise<void>;
}

const PREFIXES: Record<string, string> = {
  wd: "http://www.wikidata.org/entity/",
  wdt: "http://www.wikidata.org/prop/direct/",
  p: "http://www.wikidata.org/prop/",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
  skos: "http://www.w3.org/2004/02/skos/core#",
  schema: "http://schema.org/",
};
const full = (name: string) => name.replace(/^(\w+):/, (_, prefix: string) => PREFIXES[prefix]!);

type Term = { type: "uri" | "literal"; value: string; "xml:lang"?: string };
type Row = Record<string, Term>;
const uri = (value: string): Term => ({ type: "uri", value });
const text = (value: string, language?: string): Term => ({ type: "literal", value, ...(language ? { "xml:lang": language } : {}) });

/**
 * Answers the questions of the importer like Wikidata's query service. It reads
 * from a question which items and properties are asked for, and sends no others.
 */
export async function startFakeWikidata(items: MadeUpItem[]): Promise<FakeWikidata> {
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const query = new URLSearchParams(body).get("query") ?? "";
    fake.asked.push({ query, userAgent: request.headers["user-agent"] });
    const interference = fake.interfere?.(query);
    if (interference === "break off") return response.writeHead(200).end('{"results":{"bindings":[{"item":\njava.util.concurrent.TimeoutException');
    if (interference) return response.writeHead(interference.status, interference.headers).end();
    const rows = answer(items, query);
    if (!rows) return response.writeHead(400).end();
    return response
      .writeHead(200, { "content-type": "application/sparql-results+json" })
      .end(JSON.stringify({ head: { vars: [] }, results: { bindings: rows } }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: FakeWikidata = {
    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/sparql`,
    asked: [],
    interfere: null,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return fake;
}

/** Null for a question it doesn't know. */
function answer(items: MadeUpItem[], query: string): Row[] | null {
  if (/wdt:P279\* wd:Q7889/.test(query)) return GAME_KINDS.map((kind) => ({ class: uri(full(`wd:${kind}`)) }));
  if (query.includes("ps:P444")) return reviews(items, query);
  if (query.includes("ps:P166")) return awards(items, query);
  const wanted = valuesOf(query, "item");
  if (wanted) return items.filter((item) => wanted.includes(`wd:${item.item}`)).flatMap((item) => details(item, query));

  const [, property, value] = /\?item wdt:(P\d+) (\S+) ; schema:version \?version/.exec(query) ?? [];
  if (!property || !value) return null;
  const kinds = value === "?class" ? valuesOf(query, "class")! : [value];
  const [, unless] = /FILTER NOT EXISTS \{ \?item wdt:(P\d+) \[\] \}/.exec(query) ?? [];
  return items
    .filter((item) => !unless || !item.claims[unless])
    .filter((item) => (value === "[]" ? item.claims[property] : item.claims[property]?.some((kind) => kinds.includes(`wd:${String(kind)}`))))
    .map((item) => ({ item: uri(full(`wd:${item.item}`)), version: text(String(item.version)) }));
}

/** Only what the question lets through, so that a question for too much is noticed. */
function reviews(items: MadeUpItem[], query: string): Row[] {
  const reviewers = valuesOf(query, "by") ?? [];
  const collectors = /FILTER NOT EXISTS \{ VALUES \?collector/.test(query) ? (valuesOf(query, "collector") ?? []) : [];
  return items.flatMap((item) => (item.reviews ?? [])
    .filter(({ by, statedIn, deprecated }) => reviewers.includes(`wd:${by}`) && !collectors.includes(`wd:${statedIn}`) && !deprecated)
    .map(({ by, score, url }, index) => ({ statement: uri(`http://www.wikidata.org/entity/statement/${item.item}-${index}`), item: uri(full(`wd:${item.item}`)), by: uri(full(`wd:${by}`)), score: text(score), ...(url ? { url: uri(url) } : {}) })));
}

function awards(items: MadeUpItem[], query: string): Row[] {
  const wanted = valuesOf(query, "award") ?? [];
  return items.flatMap((item) => (item.awards ?? [])
    .filter(({ award }) => wanted.includes(`wd:${award}`))
    .map(({ award, date }) => ({ item: uri(full(`wd:${item.item}`)), award: uri(full(`wd:${award}`)), date: text(date) })));
}

function details(item: MadeUpItem, query: string): Row[] {
  const rows: Row[] = [];
  const add = (property: string, value: Term, more: Row = {}) =>
    rows.push({ item: uri(full(`wd:${item.item}`)), property: uri(full(property)), value, ...more });
  for (const property of valuesOf(query, "property") ?? []) {
    if (property === "schema:version") add(property, text(String(item.version)));
    else if (property === "rdfs:label") for (const [language, label] of Object.entries(item.labels)) add(property, text(label, language));
    else if (property === "skos:altLabel") {
      for (const [language, names] of Object.entries(item.aliases ?? {})) for (const name of names) add(property, text(name, language));
    } else {
      for (const claim of item.claims[property.replace("wdt:", "")] ?? []) {
        const value = typeof claim === "string" ? claim : claim.value;
        add(property, /^Q\d+$/.test(value) ? uri(full(`wd:${value}`)) : /^https?:/.test(value) ? uri(value) : text(value));
      }
    }
  }
  const [, statement] = /\?item p:(P\d+) \?statement/.exec(query) ?? [];
  for (const claim of (statement && item.claims[statement]) || []) {
    const { value, number, deprecated } = typeof claim === "string" ? { value: claim, number: undefined, deprecated: undefined } : claim;
    if (!deprecated) add(`p:${statement}`, text(value), number ? { number: text(number) } : {});
  }
  const wikis = (valuesOf(query, "wiki") ?? []).map((wiki) => wiki.slice(1, -1));
  for (const article of item.articles ?? []) if (wikis.some((wiki) => article.startsWith(wiki))) add("schema:about", uri(article));
  return rows;
}

/** What stands in `VALUES ?name { … }`. */
function valuesOf(query: string, name: string): string[] | null {
  return new RegExp(`VALUES \\?${name} \\{([^}]*)\\}`).exec(query)?.[1]!.trim().split(/\s+/) ?? null;
}
