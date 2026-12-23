import type { Row } from "./client.ts";
import { isAllowedUrl, LINK_KINDS, pickWikipedia, WIKIPEDIAS } from "./links.ts";

/** IGDB's id of a game: its words in the address. The number stands beside it as a qualifier. */
const IGDB_SLUG = "P5794";
const IGDB_NUMBER = "P9043";
const STEAM_APP = "P1733";
const INSTANCE_OF = "P31";
const PUBLISHED = "P577";
const TITLE = "P1476";
const VIDEO_GAME = "Q7889";
/** Not below "video game" in Wikidata's tree, but IGDB lists mods as games. */
const MOD = "Q865493";

/**
 * Everything we ask about an item. Wikidata also has the ids of OpenCritic and
 * Metacritic. Their terms forbid us to use them, so they are not in this list
 * and never leave Wikidata. Scores have a question of their own, in reviews.ts.
 */
const PROPERTIES = [
  "schema:version", "rdfs:label", "skos:altLabel",
  ...[TITLE, INSTANCE_OF, PUBLISHED, IGDB_NUMBER, STEAM_APP, ...LINK_KINDS.map((link) => link.property)].map((id) => `wdt:${id}`),
];

/** The longest name we believe. Beyond this it is a description. */
const LONGEST_NAME = 200;

/** All kinds of video games in Wikidata's tree of kinds, from expansions to browser games. */
export const GAME_CLASSES_QUERY = `SELECT ?class WHERE { ?class wdt:P279* wd:${VIDEO_GAME} }`;

/**
 * Everything that has an id of a game or is called one, each with its version.
 * In parts, because all of it at once takes nearly as long as the service allows.
 */
export function listQueries(classes: string[]): string[] {
  const withoutIgdb = `FILTER NOT EXISTS { ?item wdt:${IGDB_SLUG} [] }`;
  return [
    `SELECT ?item ?version WHERE { ?item wdt:${IGDB_SLUG} [] ; schema:version ?version }`,
    `SELECT ?item ?version WHERE { ?item wdt:${STEAM_APP} [] ; schema:version ?version ${withoutIgdb} }`,
    `SELECT ?item ?version WHERE { ?item wdt:${INSTANCE_OF} wd:${VIDEO_GAME} ; schema:version ?version ${withoutIgdb} }`,
    `SELECT ?item ?version WHERE { VALUES ?class { ${classes
      .filter((id) => id !== VIDEO_GAME)
      .map((id) => `wd:${id}`)
      .join(" ")} } ?item wdt:${INSTANCE_OF} ?class ; schema:version ?version ${withoutIgdb} }`,
  ];
}

/**
 * The hint is for Blazegraph, the program behind the service: it keeps to the
 * order given here. In its own order it needs more than a minute instead of two
 * seconds. For the same reason every part names the items again.
 */
export function detailsQuery(items: string[]): string {
  const these = `VALUES ?item { ${items.map((id) => `wd:${id}`).join(" ")} }`;
  return `SELECT ?item ?property ?value ?number WHERE {
  hint:Query hint:optimizer "None" .
  { ${these} VALUES ?property { ${PROPERTIES.join(" ")} } ?item ?property ?value }
  UNION { ${these} ?item p:${IGDB_SLUG} ?statement . ?statement ps:${IGDB_SLUG} ?value ; wikibase:rank ?rank .
    FILTER(?rank != wikibase:DeprecatedRank) OPTIONAL { ?statement pq:${IGDB_NUMBER} ?number } BIND(p:${IGDB_SLUG} AS ?property) }
  UNION { ${these} VALUES ?wiki { ${WIKIPEDIAS.map((language) => `<https://${language}.wikipedia.org/>`).join(" ")} }
    ?value schema:about ?item ; schema:isPartOf ?wiki . BIND(schema:about AS ?property) }
}`;
}

export interface WikidataItem {
  item: string;
  version: number;
  kind: "game" | "other";
  label: string | null;
  releaseYear: number | null;
  igdbIds: number[];
  igdbSlugs: string[];
  steamIds: string[];
  names: { name: string; language: string }[];
  links: { kind: string; url: string }[];
}

/** The id in an address like http://www.wikidata.org/entity/Q279446, or null when it is something else. */
export function idOf(value: string | undefined): string | null {
  return /^http:\/\/www\.wikidata\.org\/(?:entity|prop(?:\/direct)?)\/([PQ][1-9]\d*)$/.exec(value ?? "")?.[1] ?? null;
}

/** Puts the rows of an answer together, one item each. An item without a version is gone from Wikidata. */
export function readItems(rows: Row[], classes: ReadonlySet<string>): WikidataItem[] {
  return [...Map.groupBy(rows, (row) => idOf(row.item?.value))].flatMap(([item, own]) => {
    const said = Map.groupBy(own, (row) => propertyOf(row.property?.value));
    const values = (property: string) => (said.get(property) ?? []).map((row) => row.value!.value).toSorted();
    const version = Number(values("version")[0]);
    if (!item || !Number.isSafeInteger(version)) return [];
    const igdb = (said.get(IGDB_SLUG) ?? []).map((row) => ({ slug: row.value!.value, number: igdbNumber(row.number?.value) }));
    const years = values(PUBLISHED).flatMap((date) => /^(\d{4})-/.exec(date)?.[1] ?? []).map(Number);
    return [
      {
        item,
        version,
        kind: values(INSTANCE_OF).some((value) => classes.has(idOf(value) ?? "") || idOf(value) === MOD) ? "game" : "other",
        label: readLabel(said.get("label") ?? []),
        releaseYear: years.length > 0 ? Math.min(...years) : null,
        igdbIds: unique([...igdb.map((id) => id.number), ...values(IGDB_NUMBER).map(igdbNumber)].filter((id) => id !== null)),
        igdbSlugs: unique(igdb.filter((id) => id.number === null).map((id) => id.slug)),
        steamIds: unique(values(STEAM_APP).filter((id) => /^[1-9]\d{0,9}$/.test(id))),
        names: readNames([...(said.get("label") ?? []), ...(said.get(TITLE) ?? []), ...(said.get("altLabel") ?? [])]),
        links: readLinks(values),
      },
    ];
  });
}

function propertyOf(value: string | undefined): string {
  return idOf(value) ?? /[/#](version|label|altLabel|about)$/.exec(value ?? "")?.[1] ?? "";
}

function igdbNumber(value: string | undefined): number | null {
  return value !== undefined && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}

const languageOf = (row: Row) => row.value!["xml:lang"] ?? "";
/** English first, then "mul", which is Wikidata's name for every language. */
const placeOf = (language: string) => (language === "en" ? "0" : language === "mul" ? "1" : `2${language}`);
const byLanguage = (a: Row, b: Row) => (placeOf(languageOf(a)) < placeOf(languageOf(b)) ? -1 : 1);

function readLabel(labels: Row[]): string | null {
  return labels.toSorted(byLanguage)[0]?.value?.value ?? null;
}

/** Each name once, with the first language that uses it. */
function readNames(rows: Row[]): WikidataItem["names"] {
  const names = new Map<string, string>();
  for (const row of rows.toSorted(byLanguage)) {
    const name = row.value!.value.trim();
    if (name && name.length <= LONGEST_NAME && !names.has(name)) names.set(name, languageOf(row));
  }
  return [...names].map(([name, language]) => ({ name, language }));
}

/** One link per kind. Which one of several is always the same, so that reading an item again changes nothing. */
function readLinks(values: (property: string) => string[]): WikidataItem["links"] {
  const links = new Map<string, string>();
  const wikipedia = pickWikipedia(values("about").filter(isAllowedUrl));
  if (wikipedia) links.set(`wikipedia-${wikipedia.language}`, wikipedia.url);
  for (const { kind, property, url } of LINK_KINDS) {
    if (links.has(kind)) continue;
    const first = values(property).map((value) => url(value)).find(isAllowedUrl);
    if (first) links.set(kind, first);
  }
  return [...links].map(([kind, url]) => ({ kind, url }));
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
