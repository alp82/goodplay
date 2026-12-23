/** The little of Wikipedia's markup that stands in and around a table of reviews. */

/** The text from the "{{" at this place up to the "}}" that belongs to it. */
function templateAt(text: string, start: number): string {
  let depth = 0;
  for (let place = start; place < text.length - 1; place += 1) {
    const two = text.slice(place, place + 2);
    if (two === "{{") depth += 1;
    else if (two === "}}") depth -= 1;
    else continue;
    place += 1;
    if (depth === 0) return text.slice(start, place + 1);
  }
  return text.slice(start);
}

/** Every template of this name, as the fields it was given, in their order. */
export function* templatesIn(text: string, name: RegExp): Generator<[field: string, value: string][]> {
  for (const { index } of text.matchAll(name)) {
    const [, ...parts] = splitFields(templateAt(text, index).slice(2, -2));
    yield parts.flatMap((part): [string, string][] => {
      const equals = part.indexOf("=");
      return equals < 0 ? [] : [[part.slice(0, equals).trim(), part.slice(equals + 1).trim()]];
    });
  }
}

/** Splits at each "|" that isn't inside a link, another template or a footnote. */
function splitFields(text: string): string[] {
  const parts: string[] = [];
  let [depth, from] = [0, 0];
  for (let place = 0; place < text.length; place += 1) {
    const two = text.slice(place, place + 2);
    if (two === "{{" || two === "[[") depth += 1;
    else if (two === "}}" || two === "]]") depth -= 1;
    else {
      if (two === "<r") place += Math.max(footnoteAt(text, place).length - 1, 0);
      else if (text[place] === "|" && depth === 0) {
        parts.push(text.slice(from, place));
        from = place + 1;
      }
      continue;
    }
    place += 1;
  }
  return [...parts, text.slice(from)];
}

const FOOTNOTE = /<ref\b([^>]*?)(?:\/>|>([\s\S]*?)<\/ref\s*>)/gi;
const footnoteAt = (text: string, place: number): string => {
  const [found] = new RegExp(FOOTNOTE.source, "iy").exec(text.slice(place, place + 10_000)) ?? [];
  return found ?? "";
};
const nameIn = (attributes: string) => /\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'/>]+))/i.exec(attributes)?.slice(1).find((name) => name !== undefined)?.trim();

/** What the footnotes with a name say. They can stand anywhere in an article and be used again elsewhere. */
export function namedFootnotes(text: string): Map<string, string> {
  const notes = new Map<string, string>();
  for (const [, attributes, content] of text.matchAll(FOOTNOTE)) {
    const name = nameIn(attributes ?? "");
    if (name && content && !notes.has(name)) notes.set(name, content);
  }
  return notes;
}

/** A text without its footnotes, and what those say. */
export function splitFootnotes(text: string, notes: ReadonlyMap<string, string>): { text: string; footnotes: string[] } {
  const footnotes: string[] = [];
  const named = (name: string | undefined) => (name && notes.get(name)) || [];
  const rest = text
    .replace(FOOTNOTE, (_, attributes: string, content: string | undefined) => {
      footnotes.push(...[content ?? named(nameIn(attributes))].flat());
      return "";
    })
    // {{r|name|another name}} is short for footnotes with these names.
    .replace(/\{\{\s*r\s*\|([^{}]*)\}\}/gi, (_, names: string) => {
      footnotes.push(...names.split("|").flatMap((name) => named(name.trim())));
      return "";
    });
  return { text: rest, footnotes };
}

/** Where a footnote leads. A page that is gone from its site is read in the archive. */
export function linkIn(footnote: string): string | null {
  const field = (name: string) => new RegExp(String.raw`\|\s*${name}\s*=\s*(https?://[^\s|}<>"]+)`, "i").exec(footnote)?.[1];
  const archived = field("archive-?url");
  const isLive = /\|\s*url-status\s*=\s*live\b/i.test(footnote);
  return (isLive ? undefined : archived) ?? field("url") ?? archived ?? /\[(https?:\/\/[^\s\]<>"]+)/.exec(footnote)?.[1] ?? null;
}

/** Templates that only dress up their text. Of all others nothing is kept, because most are notes. */
const DRESS = new Map<string, (values: string[]) => string>(Object.entries({
  ...Object.fromEntries(["nowrap", "nobr", "small", "smaller", "abbr", "tooltip", "nihongo"].map((name) => [name, ([text]: string[]) => text ?? ""])),
  ...Object.fromEntries(["plainlist", "plain list", "ubl", "unbulleted list", "flatlist"].map((name) => [name, (texts: string[]) => texts.join(", ")])),
  ...Object.fromEntries(["rating", "stars", "star"].map((name) => [name, ([value, scale]: string[]) => (value ? `${value}/${scale || 5}` : "")])),
  lang: ([, text]) => text ?? "",
  "'": () => "'",
  nbsp: () => " ",
}));

/** {{ill|Play Time (magazine)|lt=Play Time|de|Play Time}} is a link to an article in another language. */
function undress(content: string): string {
  const [name = "", ...parts] = content.split("|").map((part) => part.trim());
  const values = parts.filter((part) => !/^[\w-]+\s*=/.test(part));
  if (/^(ill|interlanguage link)$/i.test(name)) return parts.find((part) => /^lt\s*=/.test(part))?.replace(/^lt\s*=\s*/, "") ?? values[0] ?? "";
  return DRESS.get(name.toLowerCase())?.(values) ?? "";
}

const LETTERS = new Map(Object.entries({ nbsp: " ", thinsp: " ", ndash: "–", mdash: "—", minus: "−", amp: "&", quot: '"' }));

/** The words a reader sees. Lines and points become commas. */
export function plainText(markup: string): string {
  let text = markup
    .replace(/\[\[(?:[^[\]|]*\|)?([^[\]|]*)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1");
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(/\{\{([^{}]*)\}\}/g, (_, content: string) => undress(content));
  }
  return text
    .replace(/<br\s*\/?>|\n\s*\*?/gi, ", ")
    .replace(/<[^>]*>|'{2,}|[{}[\]]/g, "")
    .replace(/&(\w+);/g, (entity, name: string) => LETTERS.get(name) ?? entity)
    .replace(/\s+/g, " ")
    .replace(/(?:\s*,)+\s*/g, ", ")
    .replace(/^[\s,*]+|[\s,]+$/g, "");
}
