import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

interface MadeUpReviews {
  positive: number;
  negative: number;
  reportedTotal?: number;
}

/** What an app has. Without its own numbers for them, nobody said anything lately or on a Steam Deck. */
export interface MadeUpTotals extends MadeUpReviews {
  recent?: MadeUpReviews;
  deck?: MadeUpReviews;
}

/** What the shop in Germany shows of an app. One without an entry is hidden there. */
export interface MadeUpShopItem {
  age?: string;
  /** In place of the short description, which is in German. */
  description?: string;
}

type Send = (status: number, body: unknown, headers?: Record<string, string>) => void;

/** Steam can leave out a count of zero. */
const nonzero = (votes: number) => votes || undefined;

export interface FakeSteam {
  apiUrl: string;
  /** The app ids whose totals were asked for, in order. */
  asked: string[];
  /** The same for a part of the reviews: "recent 220" or "deck 220". */
  askedParts: string[];
  /** The app ids in each question to the shop. */
  askedShop: string[][];
  /** Called before each answer, with "shop" for the shop's. A returned status is sent instead. */
  interfere: ((appId: string) => { status: number; headers?: Record<string, string> } | undefined) | null;
  close(): Promise<void>;
}

/**
 * Answers like Steam's GetAppReviews and GetItems. The shape is copied from real answers,
 * including the review with its author that comes with the totals. All values
 * are made up.
 */
export async function startFakeSteam(totals: Map<string, MadeUpTotals>, shop = new Map<string, MadeUpShopItem>()): Promise<FakeSteam> {
  const server = createServer((request, response) => {
    const url = new URL(request.url!, "http://localhost");
    const send: Send = (status, body, headers = {}) =>
      response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
    if (url.pathname.startsWith("/IStoreBrowseService/GetItems/")) return answerForShop(url, send);
    answerAboutReviews(url, send);
  });
  function answerAboutReviews(url: URL, send: Send): void {
    const input = JSON.parse(url.searchParams.get("input_json") ?? "{}") as {
      appid: number; languages?: string[]; purchase_type?: number;
      date_range_start?: number; date_range_end?: number; primarily_steam_deck?: boolean;
    };
    const appId = String(input.appid);
    // Steam ignores a range with only one end.
    const part = input.primarily_steam_deck ? "deck" : input.date_range_start && input.date_range_end ? "recent" : null;
    if (part) fake.askedParts.push(`${part} ${appId}`);
    else fake.asked.push(appId);
    const interference = fake.interfere?.(appId);
    if (interference) return send(interference.status, {}, interference.headers);
    const every = totals.get(appId);
    const known = part && every ? (every[part] ?? { positive: 0, negative: 0 }) : every;
    if (!known) return send(200, { response: {} }, { "x-eresult": "42" });
    // Without these filters Steam counts only reviews in English, or only by people who bought the game there.
    const everyone = input.purchase_type === 1 && input.languages?.[0] === "all";
    const app = everyone ? known : { positive: Math.ceil(known.positive / 10), negative: Math.ceil(known.negative / 10) };
    const all = app.positive + app.negative;
    send(200, {
      response: {
        query_summary: {
          num_reviews: all > 0 ? 1 : 0,
          review_score: all > 0 ? 8 : 0,
          review_score_desc: all > 0 ? "Made-up label" : "No user reviews",
          total_positive: app.positive,
          total_negative: nonzero(app.negative),
          total_reviews: known.reportedTotal ?? all,
        },
        reviews: all > 0
          ? [
              {
                recommendationid: "1",
                author: { steamid: "76561190000000000", num_reviews: 3, playtime_forever: 90 },
                language: "english",
                review: "PRIVATE REVIEW TEXT",
                voted_up: true,
              },
            ]
          : [],
        cursor: "AoJ4made+up",
        total_matching: all,
      },
    });
  }
  function answerForShop(url: URL, send: Send): void {
    const { ids, context } = JSON.parse(url.searchParams.get("input_json") ?? "{}") as { ids: { appid: number }[]; context: { language: string; country_code: string } };
    fake.askedShop.push(ids.map(({ appid }) => String(appid)));
    const interference = fake.interfere?.("shop");
    if (interference) return send(interference.status, {}, interference.headers);
    const isGerman = context.language === "german" && context.country_code === "DE";
    send(200, { response: { store_items: ids.map(({ appid }) => shopItem(appid, isGerman ? shop.get(String(appid)) : undefined)) } });
  }
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: FakeSteam = {
    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    asked: [],
    askedParts: [],
    askedShop: [],
    interfere: null,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return fake;
}

/** Shaped like a real answer, without the parts about prices and categories. */
function shopItem(appid: number, item: MadeUpShopItem | undefined) {
  if (!item) return { item_type: 0, id: appid, success: 15, visible: false, name: "", appid: 0 };
  return {
    item_type: 0, id: appid, success: 1, visible: true, name: "Made-up game", appid, type: 0,
    basic_info: { short_description: item.description ?? "Ein erfundenes Spiel, das es bei Steam nicht gibt und mit dem niemand spielt." },
    ...(item.age && { game_rating: { rating: item.age, agency: 17, banned: false, required_age: 0, use_age_gate: false } }),
  };
}
