import { boundedText, describeError, retryAfter } from "../http.ts";
import { MAX_VOTES } from "../scoring/observations.ts";

const API_URL = "https://api.steampowered.com";
const REQUEST_TIMEOUT = 20_000;

/**
 * Which reviews the totals cover. Stored with every observation, because other filters give other totals.
 * Steam's own score leaves out players who didn't buy the game there. For a free game that is nearly everyone:
 * 1,595 of 1.1 million for Apex Legends, and those few are far happier with it.
 */
export const STEAM_REVIEW_FILTERS = {
  languages: "all",
  purchases: "all",
  offTopicReviews: "left out",
} as const;

/** k_EUserReviewsPurchaseType_All */
const ALL_PURCHASES = 1;

export type SteamAnswer =
  | { kind: "totals"; positive: number; negative: number; label: string }
  | { kind: "no-reviews" }
  | { kind: "unknown-app" }
  | { kind: "slow-down"; retryAfter: number | undefined }
  | { kind: "error"; reason: string };

/** The reviews of some days, or those of people who play the game mostly on a Steam Deck. */
export type ReviewPart = { from: Date; to: Date } | "steam-deck";

export interface SteamClient {
  /** Of all reviews, or of a part of them. */
  reviewTotals(appId: string, part?: ReviewPart): Promise<SteamAnswer>;
}

/**
 * Asks for an app's review totals. Steam sends them only together with a page
 * of reviews, so one review comes along. It is dropped here: nothing but the
 * totals leaves this function, and errors never quote the body.
 */
export function createSteamClient(options: { apiUrl?: string } = {}): SteamClient {
  const apiUrl = options.apiUrl ?? API_URL;
  return {
    async reviewTotals(appId, part) {
      const input = JSON.stringify({
        appid: Number(appId),
        languages: ["all"],
        review_type: 0,
        purchase_type: ALL_PURCHASES,
        filter_offtopic_activity: true,
        num_per_page: 1,
        ...partFilters(part),
      });
      try {
        const response = await fetch(
          `${apiUrl}/IUserReviewsService/GetAppReviews/v1/?input_json=${encodeURIComponent(input)}`,
          { headers: { Accept: "application/json", "User-Agent": "GoodPlay" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT) },
        );
        if (response.status === 429) return { kind: "slow-down", retryAfter: retryAfter(response.headers) };
        if (!response.ok) return { kind: "error", reason: `Steam answered with status ${response.status}` };
        return readTotals(await response.json(), response.headers.get("x-eresult"));
      } catch (error) {
        return { kind: "error", reason: error instanceof SyntaxError ? "Steam sent no valid JSON" : describeError(error) };
      }
    },
  };
}

const seconds = (time: Date) => Math.floor(time.getTime() / 1000);

/** With only one of the two dates Steam counts all reviews. */
function partFilters(part: ReviewPart | undefined) {
  if (part === undefined) return {};
  return part === "steam-deck" ? { primarily_steam_deck: true } : { date_range_start: seconds(part.from), date_range_end: seconds(part.to) };
}

/** Steam's result code for "no match". Other answers without totals are a fault on Steam's side. */
const NO_SUCH_APP = "42";

function readTotals(body: unknown, result: string | null): SteamAnswer {
  const summary = (body as { response?: { query_summary?: Record<string, unknown> } } | null)?.response?.query_summary;
  // For an app that doesn't exist Steam answers 200 with an empty response.
  if (!summary) {
    return result === NO_SUCH_APP
      ? { kind: "unknown-app" }
      : { kind: "error", reason: `Steam sent no totals, with result code ${/^\d+$/.test(result ?? "") ? result : "unknown"}` };
  }
  const { total_positive: positive = 0, total_negative: negative = 0, total_reviews: total } = summary;
  if (!isCount(positive) || !isCount(negative)) return { kind: "error", reason: "Steam sent totals that are no counts" };
  if (positive + negative > MAX_VOTES) return { kind: "error", reason: "Steam sent more reviews than fit in the catalog" };
  if (total !== undefined && (!isCount(total) || total !== positive + negative)) {
    return { kind: "error", reason: "Steam's review counts don't add up" };
  }
  if (positive + negative === 0) return { kind: "no-reviews" };
  const label = typeof summary.review_score_desc === "string" ? summary.review_score_desc : "";
  return { kind: "totals", positive, negative, label };
}

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

/** Once, with no redirects or retries. Even the cause of an exception might contain the address. */
export async function ownedGames(steamId: string, key: string): Promise<unknown> {
  try {
    const url = new URL("/IPlayerService/GetOwnedGames/v1/", API_URL);
    url.search = new URLSearchParams({ steamid: steamId, include_appinfo: "0", include_played_free_games: "1" }).toString();
    const response = await fetch(url, {
      headers: { "x-webapi-key": key, "user-agent": "GoodPlay" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(6_000),
    });
    const text = await boundedText(response, 12_000_000);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}
