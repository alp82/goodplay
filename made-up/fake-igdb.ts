import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { type Clock, systemClock } from "../core/limiter.ts";
import type { IgdbTables, Row } from "./tables.ts";

/** Where a field with a dot leads, for example `cover.image_id`. */
const EXPANDABLE: Record<string, string> = {
  cover: "covers",
  alternative_names: "alternative_names",
  game_localizations: "game_localizations",
  involved_companies: "involved_companies",
  release_dates: "release_dates",
  external_games: "external_games",
  websites: "websites",
  artworks: "artworks",
  screenshots: "screenshots",
  multiplayer_modes: "multiplayer_modes",
  language_supports: "language_supports",
  age_ratings: "age_ratings",
  videos: "game_videos",
  entity_type: "entity_types",
  report_type: "report_types",
};

export interface FakeIgdb {
  apiUrl: string;
  tokenUrl: string;
  credentials: { clientId: string; clientSecret: string };
  /** What the server saw, to check that the limits were kept. */
  seen: { requests: string[]; mostOpen: number; tooMany: number; tokens: number };
  /** Called before each request. A returned status is sent instead of an answer. */
  interfere: ((endpoint: string, body: string) => { status: number; headers?: Record<string, string> } | undefined) | null;
  /** Makes every token handed out so far invalid. */
  expireTokens(): void;
  close(): Promise<void>;
}

/**
 * Answers like IGDB as far as its documentation describes it: the token
 * exchange, the headers, the part of the query language that the importer
 * uses, a default of 10 and a limit of 500 rows, 4 requests a second and 8
 * open ones. Everything it serves is made up.
 */
export async function startFakeIgdb(
  tables: IgdbTables,
  options: { clock?: Clock; latency?: number; enforceLimits?: boolean } = {},
): Promise<FakeIgdb> {
  const { clock = systemClock, latency = 0, enforceLimits = true } = options;
  const starts: number[] = [];
  const tokens = new Set<string>();
  let open = 0;

  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, "http://localhost");
    const body = await readBody(request);
    if (url.pathname === "/oauth2/token") return exchangeToken(url, body, response);
    open += 1;
    fake.seen.mostOpen = Math.max(fake.seen.mostOpen, open);
    try {
      const now = clock.now();
      starts.push(now);
      while (starts[0]! <= now - 1000) starts.shift();
      if (latency > 0) await clock.sleep(latency);
      const endpoint = url.pathname.replace(/^\/v4\//, "");
      fake.seen.requests.push(`${endpoint} ${body}`);
      if (enforceLimits && (starts.length > 4 || open > 8)) {
        fake.seen.tooMany += 1;
        return send(response, 429, { message: "Too Many Requests" });
      }
      const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? "")?.[1];
      if (request.headers["client-id"] !== fake.credentials.clientId || !token || !tokens.has(token)) {
        return send(response, 401, { message: "Authorization Failure. Have you tried:" });
      }
      const interference = fake.interfere?.(endpoint, body);
      if (interference) return send(response, interference.status, { message: "Interference" }, interference.headers);
      if (request.method !== "POST") return send(response, 405, { message: "Use POST" });
      return answer(tables, endpoint, body, response);
    } finally {
      open -= 1;
    }
  });

  function exchangeToken(url: URL, body: string, response: ServerResponse): void {
    const params = new URLSearchParams(body || url.search);
    const { clientId, clientSecret } = fake.credentials;
    if (params.get("client_id") !== clientId || params.get("client_secret") !== clientSecret) {
      return send(response, 403, { status: 403, message: "invalid client secret" });
    }
    if (params.get("grant_type") !== "client_credentials") return send(response, 400, { message: "missing grant type" });
    fake.seen.tokens += 1;
    const token = `made-up-token-${fake.seen.tokens}`;
    tokens.add(token);
    return send(response, 200, { access_token: token, expires_in: 5_587_808, token_type: "bearer" });
  }

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const fake: FakeIgdb = {
    apiUrl: `${origin}/v4`,
    tokenUrl: `${origin}/oauth2/token`,
    credentials: { clientId: "made-up-client", clientSecret: "made-up-secret" },
    seen: { requests: [], mostOpen: 0, tooMany: 0, tokens: 0 },
    interfere: null,
    expireTokens: () => tokens.clear(),
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return fake;
}

async function readBody(request: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body;
}

function send(response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
}

function answer(tables: IgdbTables, path: string, body: string, response: ServerResponse): void {
  const counting = path.endsWith("/count");
  const endpoint = path.replace(/\/count$/, "");
  const query = parseQuery(body);
  if (typeof query === "string") {
    return send(response, 400, [{ title: "Syntax Error", status: 400, cause: query }]);
  }
  const rows = [...tables.table(endpoint).values()].filter((row) => query.where.every((matches) => matches(row)));
  if (counting) return send(response, 200, { count: rows.length });
  rows.sort((a, b) => (query.descending ? b.id - a.id : a.id - b.id));
  return send(response, 200, rows.slice(0, query.limit).map((row) => pickFields(tables, row, query.fields)));
}

interface Query {
  fields: string[];
  where: ((row: Row) => boolean)[];
  descending: boolean;
  limit: number;
}

/** Reads the statements the importer sends. Returns what is wrong when there is one it doesn't know. */
function parseQuery(body: string): Query | string {
  const query: Query = { fields: [], where: [], descending: false, limit: 10 };
  for (const statement of body.split(";").map((part) => part.trim()).filter(Boolean)) {
    const [, keyword, rest] = /^(\w+)\s+(.+)$/s.exec(statement) ?? [];
    if (keyword === "fields") query.fields = rest!.split(",").map((field) => field.trim());
    else if (keyword === "limit") {
      query.limit = Number(rest);
      if (!(query.limit >= 1 && query.limit <= 500)) return "limit must be between 1 and 500";
    } else if (keyword === "sort") {
      const [, direction] = /^id (asc|desc)$/.exec(rest!) ?? [];
      if (!direction) return `unknown sort ${rest}`;
      query.descending = direction === "desc";
    } else if (keyword === "where") {
      for (const condition of rest!.split("&").map((part) => part.trim())) {
        const matcher = parseCondition(condition);
        if (!matcher) return `unknown condition ${condition}`;
        query.where.push(matcher);
      }
    } else return `unknown statement ${statement}`;
  }
  return query;
}

function parseCondition(condition: string): ((row: Row) => boolean) | null {
  const [, field, operator, operand] = /^(\w+)\s*(>=|<=|=|>|<)\s*(\(?[\d,\s]+\)?)$/.exec(condition) ?? [];
  if (!field || !operator || !operand) return null;
  if (operand.startsWith("(")) {
    const ids = new Set(operand.slice(1, -1).split(",").map(Number));
    return operator === "=" ? (row) => ids.has(Number(row[field])) : null;
  }
  const wanted = Number(operand);
  return (row) => {
    const value = row[field];
    if (typeof value !== "number") return false;
    if (operator === ">=") return value >= wanted;
    if (operator === "<=") return value <= wanted;
    if (operator === ">") return value > wanted;
    if (operator === "<") return value < wanted;
    return value === wanted;
  };
}

/** The id always comes along, a field without a value never does. */
function pickFields(tables: IgdbTables, row: Row, fields: string[]): Row {
  const picked: Row = { id: row.id };
  for (const field of fields) {
    const [name, inner] = field.split(".") as [string, string | undefined];
    const value = row[name];
    if (value === undefined || value === null) continue;
    if (inner === undefined) {
      picked[name] = value;
      continue;
    }
    const table = tables.table(EXPANDABLE[name]!);
    const expand = (id: number, before: Row | undefined) => ({
      ...before,
      ...pickFields(tables, table.get(id) ?? { id }, [inner]),
    });
    const before = picked[name];
    picked[name] = Array.isArray(value)
      ? value.map((id: number, index) => expand(id, (before as Row[] | undefined)?.[index]))
      : expand(value as number, before as Row | undefined);
  }
  return picked;
}
