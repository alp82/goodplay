import { createHash } from "node:crypto";
import { createContext } from "react-router";
import { CHARTS } from "../charts/address.ts";
import { landOnceCalled } from "../word-planet/moved.server.ts";
import { isSpoiler } from "../word-planet/spoilers.ts";
import { type Land, wordCalled, type Word } from "../word-planet/words.ts";
import * as say from "../texts/pages.ts";
import { ROOT, withoutRoot } from "../../core/language.ts";

type Game = { id: number; name: string; coverImageId: string | null; erotic: boolean };
export const sharedRevision = createContext<string | null>(null);
export const sharedGame = createContext<Game | null>(null);

export type Page =
  | { kind: "list"; token: string }
  | { kind: "game"; id: number }
  | { kind: "all" | "you" }
  | { kind: "top"; words: Word[]; year?: number }
  | { kind: "group"; land: Land }
  | { kind: "word"; words: Word[] };

export const PREFIX = "/share/";
const DESIGN = "depth1";
const DAY = 86_400_000;

/** Use the cover already in the game loader. The other covers on the wheel can change every day. */
export function version(key: string, game?: Game | null, now = Date.now(), revision = ""): string {
  const identity = game && [game.id, game.name, game.coverImageId, game.erotic];
  return createHash("sha256").update(JSON.stringify([DESIGN, key, Math.floor(now / DAY), identity ?? null, revision])).digest("hex").slice(0, 16);
}

function readYear(s: string): Page | null {
  return /^\d{4}$/.test(s) && +s >= 1950 && +s <= 2100 ? { kind: "top", words: [], year: +s } : null;
}
function readListAddress(token: string): Page | null {
  return /^[a-f0-9]{48}$/.test(token) ? { kind: "list", token } : null;
}
export function readKey(key: string): Page | null {
  if (key === "all" || key === "you") return { kind: key };
  if (key === "top") return { kind: key, words: [] };
  const [kind, first, second, extra] = key.split("/");
  if (!first || extra !== undefined) return null;
  if (kind === "word") {
    const words = key.split("/").slice(1).map(wordCalled);
    if (first === second || !words.every((word) => word !== undefined)) return null;
    return { kind, words };
  }
  if (second !== undefined) return null;
  if (kind === "list") return readListAddress(first);
  if (kind === "game") return /^[1-9]\d{0,8}$/.test(first) ? { kind, id: Number(first) } : null;
  if (kind === "year") return readYear(first);
  const land = kind === "group" && (landOnceCalled(first));
  if (land) return { kind: "group", land };
  const word = kind === "top" && wordCalled(first);
  return word ? { kind: "top", words: [word] } : null;
}

function keyOf({ pathname, searchParams }: URL, game: Game | null): string {
  if (game) return `game/${game.id}`;
  const path = withoutRoot(pathname).toLowerCase().replace(/\/+$/, "");
  if (path.startsWith("/shared-list/")) return path.slice(8);
  if (path === "/games") return "all";
  if (path === "/for-you") return "you";
  if (path === "/top-games") {
    const { from, to, words } = CHARTS.read(searchParams);
    const chosen = words?.map(wordCalled).filter((word) => word !== undefined);
    const first = chosen?.find(({ address }) => isSpoiler(address)) ?? chosen?.[0];
    if (first) return `top/${first.slug}`;
    return from && from === to ? `year/${from}` : "top";
  }
  if (path.startsWith("/feel/words/")) return path.slice(6).replace(/^words/, "group");
  if (path.startsWith("/feel/")) {
    const words = path.slice(6).split("/");
    const spoiler = words.find((slug) => isSpoiler(wordCalled(slug)?.address ?? ""));
    return `word/${spoiler && words.length > 2 ? spoiler : words.slice(0, 2).join("/")}`;
  }
  return "";
}

function label(page: Page, game: Game | null) {
  switch (page.kind) {
    case "list": return "GoodPlay";
    case "game": return game?.erotic ? say.veiledGame : game?.name;
    case "all": return say.pictureNames.all;
    case "you": return say.pictureNames.you;
    case "top": return [say.pictureNames.top, page.year, page.words[0]?.text].filter(Boolean).join(" ");
    case "word": return page.words.map(({ text }) => text).join(" + ");
    case "group": return page.land.name;
  }
}

export function sharedPicture(url: URL, game: Game | null, revision = "") {
  const key = keyOf(url, game);
  const page = readKey(key);
  if (!page) return null;
  const veiled = "words" in page && page.words.some(({ address }) => isSpoiler(address));
  return { path: `${ROOT}${PREFIX}${key}/${version(key, game, Date.now(), game ? "" : revision)}.jpg`, alt: `GoodPlay – ${label(page, game)}${veiled ? say.veiledCovers : ""}` };
}

export function readAddress(path: string) {
  if (path.length > 200) return null;
  const match = /^\/share\/([a-z0-9/-]+)\/([a-f0-9]{16})\.jpg$/.exec(path);
  if (!match) return null;
  const key = match[1]!;
  const page = readKey(key);
  if (!page) return null;
  return { page, key, stamp: match[2]! };
}
