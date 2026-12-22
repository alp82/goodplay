import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeSteam {
  apiUrl: string;
  /** The app ids that were asked for, in order. */
  asked: string[];
  /** Called before each answer. A returned status is sent instead. */
  interfere: ((appId: string) => { status: number; headers?: Record<string, string> } | undefined) | null;
  close(): Promise<void>;
}

/**
 * Answers like Steam's GetAppReviews. The shape is copied from real answers,
 * including the review with its author that comes with the totals. All values
 * are made up.
 */
export async function startFakeSteam(totals: Map<string, { positive: number; negative: number }>): Promise<FakeSteam> {
  const server = createServer((request, response) => {
    const url = new URL(request.url!, "http://localhost");
    const input = JSON.parse(url.searchParams.get("input_json") ?? "{}") as {
      appid: number; languages?: string[]; purchase_type?: number;
    };
    const appId = String(input.appid);
    fake.asked.push(appId);
    const send = (status: number, body: unknown, headers: Record<string, string> = {}) =>
      response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
    const interference = fake.interfere?.(appId);
    if (interference) return send(interference.status, {}, interference.headers);
    const known = totals.get(appId);
    if (!known) return send(200, { response: {} }, { "x-eresult": "42" });
    // Without these filters Steam counts only reviews in English, or only by people who bought the game there.
    const everyone = input.purchase_type === 1 && input.languages?.[0] === "all";
    const app = everyone ? known : { positive: Math.ceil(known.positive / 10), negative: Math.ceil(known.negative / 10) };
    const all = app.positive + app.negative;
    return send(200, {
      response: {
        query_summary: {
          num_reviews: all > 0 ? 1 : 0,
          review_score: all > 0 ? 8 : 0,
          review_score_desc: all > 0 ? "Made-up label" : "No user reviews",
          total_positive: app.positive,
          total_negative: app.negative,
          total_reviews: all,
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
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: FakeSteam = {
    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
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
