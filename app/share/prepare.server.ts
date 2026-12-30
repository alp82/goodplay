import type { Book } from "../../core/lists.ts";
import { bestKnown, beside, type Cover, inOrder, sharedGame, topWith } from "../../core/catalog/share.ts";
import { findGames } from "../../core/catalog/search.ts";
import { readCovers } from "../../core/planet/address.ts";
import { nearest } from "../../core/planet/sheets.ts";
import { CHARTS } from "../charts/address.ts";
import { sql } from "../database.server.ts";
import { pictures } from "../pictures.server.ts";
import { planet } from "../planet.server.ts";
import { inOwnTitles } from "../titles.server.ts";
import { wordPlanet } from "../word-planet.server.ts";
import { isSpoiler } from "../word-planet/spoilers.ts";
import { type Land, ROUND_OF_WORDS } from "../word-planet/words.ts";
import { type Page, type readAddress, version } from "./address.server.ts";
import { PLACES, ringed } from "./rings.ts";
import type { One, Subject } from "./subject.ts";

/** Already in memory. Scores and popularity can change independently, hence the daily expiry too. */
export const listRevision = () => `${planet.shown?.file ?? ""}/${wordPlanet.revision ?? ""}`;

const layouts = PLACES.map(ringed);
const most = Math.max(...layouts.map((seats) => seats.length));
const large = new Set(layouts.flatMap((seats) => seats.flatMap(({ w }, at) => w > 132 ? at : [])));
const empty = (is: "asleep" | "place", count = most): One[] => Array.from({ length: count }, () => ({ is, isOwn: true }));

/** A veil is decided before even asking which games would hang here. */
export function veiled(page: Page): Subject | null {
  if ("words" in page && page.words.some(({ address }) => isSpoiler(address))) {
    return { kind: page.kind, words: page.words, around: empty("asleep") };
  }
  return null;
}

async function groupOf({ from, to }: Land) {
  const words = ROUND_OF_WORDS.slice(from, to).filter(({ address }) => !isSpoiler(address));
  if (!words.length) return null;
  const walls = await Promise.all(words.slice(0, 40).map(({ address }) => wall([address])));
  const ids = new Set<number>();
  for (let row = 0; row < 12; row++) for (const games of walls) {
    const game = games[row];
    if (game) ids.add(game.id);
  }
  return inOrder(sql, [...ids].slice(0, 200));
}

async function wall(addresses: string[]) {
  const games = await wordPlanet.wall(addresses);
  if (!games) throw new Error("Word order unavailable");
  return games;
}

async function list(page: Exclude<Page, { kind: "game" }>): Promise<Cover[] | null> {
  if (page.kind === "all" || page.kind === "you") return bestKnown(sql);
  if (page.kind === "group") return groupOf(page.land);
  if (page.kind === "word") {
    const games = await wall(page.words.map(({ address }) => address));
    return inOrder(sql, games.slice(0, 200).map(({ id }) => id));
  }
  if (page.kind !== "top") return null;
  if (page.words.length) {
    const ids = wordPlanet.gamesWith(page.words.map(({ address }) => address));
    if (!ids) throw new Error("Word order unavailable");
    return topWith(sql, ids);
  }
  const query = CHARTS.read(new URLSearchParams());
  if (page.year) query.from = query.to = page.year;
  return (await findGames(sql, query)).games.flatMap(({ id, coverImageId }) => coverImageId ? [{ id, cover: coverImageId }] : []);
}

/** Use the sheets for small covers. Only the front seats need anything larger. */
async function wheel(games: Cover[], own: (id: number) => boolean, signal: AbortSignal) {
  const shown = planet.shown;
  if (!shown) throw new Error("Planet unavailable");
  const seen = new Set<string>();
  const places = games.filter(({ cover }) => !seen.has(cover) && seen.add(cover)).slice(0, 84).flatMap((one) => {
    const at = shown.index.get(one.id);
    return at === undefined ? [] : [{ ...one, at }];
  });
  const packet = await planet.covers({ map: shown.file, tier: 2, who: places.map(({ at }) => at) });
  if (!packet) throw new Error("Sheets unavailable");
  const files = readCovers(new Uint8Array(packet).buffer);
  const present = places.flatMap((one, i) => files[i]?.length ? [{ ...one, file: files[i] }] : []).slice(0, most);
  let complete = files.length === places.length && files.every((bytes) => bytes.length);
  signal.throwIfAborted();
  const around = await Promise.all(present.map(async ({ id, cover, file }, at): Promise<One> => {
    const one: One = { is: "cover", file, isOwn: own(id) };
    if (large.has(at)) {
      const result = await pictures.get({ id: cover, size: "cover_big" }, "ourselves");
      if (result.is === "there") one.large = result.bytes;
      else complete = false;
    }
    return one;
  }));
  return { around, complete };
}

async function front(id: string | null, signal: AbortSignal) {
  if (!id) return { file: null, full: true };
  for (const size of ["1080p", "cover_big_2x", "cover_big"] as const) {
    signal.throwIfAborted();
    const found = await pictures.get({ id, size }, "ourselves");
    if (found.is === "there") return { file: found.bytes, full: size === "1080p" };
  }
  return { file: null, full: false };
}

export async function prepare({ page, key, stamp }: NonNullable<ReturnType<typeof readAddress>>, signal: AbortSignal, book?: Omit<Book,"key">) {
  if (page.kind === "list") {
    if (!book) return null;
    const games = await inOrder(sql,book.items.slice(0,40).map(g=>g.id));
    const around: One[] = [];
    for (const {cover} of games.slice(0,8)) {
      signal.throwIfAborted();
      const art = await pictures.get({id:cover,size:"cover_big"},"ourselves");
      if (art.is === "there") around.push({is:"cover",file:art.bytes,isOwn:true});
    }
    const subject: Subject = {kind:"game",words:[],game:{name:book.title.trim() || "GoodPlay",file:null},around};
    return {subject,complete:false};
  }
  const hidden = veiled(page);
  if (hidden) return { subject: hidden, complete: true };
  await wordPlanet.started;
  signal.throwIfAborted();
  if (page.kind === "game") {
    const game = await inOwnTitles(await sharedGame(sql, page.id));
    if (!game || version(key, game) !== stamp) return null;
    if (game.erotic) return { subject: { kind: page.kind, words: [], around: empty("asleep") }, complete: true };
    const near = planet.shown ? nearest(planet.shown, game.id) : [];
    const { games, own } = await beside(sql, game.id, near);
    const [{ file, full }, { around, complete }] = await Promise.all([
      front(game.coverImageId, signal),
      wheel(games.filter(({ id, cover }) => id !== game.id && cover !== game.coverImageId), (id) => own.has(id), signal),
    ]);
    return { subject: { kind: page.kind, words: [], game: { name: game.name, file }, around }, complete: complete && full };
  }
  const games = await list(page);
  const words = page.kind === "group" ? [{ text: page.land.name, area: page.land.area }] : "words" in page ? page.words : [];
  const subject: Subject = { kind: page.kind, words, around: [] };
  if (page.kind === "top" && page.year) subject.year = page.year;
  const { around, complete } = games ? await wheel(games, () => page.kind !== "you", signal) : { around: empty("asleep"), complete: true };
  subject.around = [...around, ...empty("place", most - around.length)];
  return { subject, complete };
}
