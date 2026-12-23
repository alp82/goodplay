import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** Somebody who has an account at Google, Discord or Steam. All of them are made up. */
export interface MadeUpPerson {
  id: string;
  email?: string;
  /** Google and Discord say whether an address is confirmed. */
  isConfirmed?: boolean;
}

/** The servers that our own ask, and whose part this one plays. */
export const PLAYS = ["accounts.google.com", "oauth2.googleapis.com", "discord.com", "steamcommunity.com"] as const;
const AS = "x-plays";
const OPENID = "http://specs.openid.net/auth/2.0";

export interface FakeWays {
  url: string;
  /** Who is in front of the browser. Null presses "Cancel". */
  visitor: MadeUpPerson | null;
  /** What our server asked them, such as "discord.com GET /api/users/@me". */
  asked: string[];
  /** Changes what Steam sends the browser back with, as somebody could who wants to deceive us. */
  forge: ((answer: URLSearchParams) => void) | null;
  /** What Steam numbers its answers with, instead of the time and something random. */
  nonce: string | null;
  /** Goes where a person's browser would go, and gives the address that they come back to. */
  visit(address: string): string;
  /** Asks this server instead of the real ones, for everything that this program fetches. Gives the way back. */
  takeOver(): () => void;
  close(): Promise<void>;
}

/**
 * Plays Google, Discord and Steam, so that each way in can be tried from the
 * first click to the last without the internet. It checks what the real ones
 * check: the secret, the code that works once, the proof that the same browser
 * comes back, and at Steam the signature, which it confirms once.
 */
export async function startFakeWays(secrets: { clientId: string; clientSecret: string }): Promise<FakeWays> {
  const codes = new Map<string, { person: MadeUpPerson; address: string; challenge: string | null }>();
  const tokens = new Map<string, MadeUpPerson>();
  const signatures = new Map<string, string>();
  const secret = () => randomBytes(24).toString("base64url");

  /** What each of them does when somebody has pressed "Continue". */
  const comeBack = (host: string, query: URLSearchParams): string => {
    const person = fake.visitor;
    if (host === "steamcommunity.com") return person ? steamSays(query, person) : `${given(query, "openid.return_to")}&${new URLSearchParams({ "openid.ns": OPENID, "openid.mode": "cancel" })}`;
    const back = new URL(given(query, "redirect_uri"));
    if (query.get("client_id") !== secrets.clientId || query.get("response_type") !== "code") throw new Error("They don't know this site.");
    back.searchParams.set("state", given(query, "state"));
    const code = secret();
    if (person) codes.set(code, { person, address: `${back.origin}${back.pathname}`, challenge: query.get("code_challenge") });
    const [name, value] = person ? ["code", code] : ["error", "access_denied"];
    back.searchParams.set(name, value);
    return back.href;
  };

  const steamSays = (query: URLSearchParams, { id }: MadeUpPerson): string => {
    const [somebody, returnTo] = [`https://steamcommunity.com/openid/id/${id}`, given(query, "openid.return_to")];
    const fields = {
      ns: OPENID, mode: "id_res", op_endpoint: "https://steamcommunity.com/openid/login", claimed_id: somebody, identity: somebody,
      return_to: returnTo, response_nonce: fake.nonce ?? `${new Date().toISOString().slice(0, 19)}Z${secret()}`, assoc_handle: "1234567890",
      signed: "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    };
    const sig = secret();
    const answer = new URLSearchParams(Object.entries({ ...fields, sig }).map(([name, value]) => [`openid.${name}`, value]));
    signatures.set(sig, signedPart(answer));
    fake.forge?.(answer);
    const back = new URL(returnTo);
    return `${back.origin}${back.pathname}?${[back.searchParams, answer].map(String).filter(Boolean).join("&")}`;
  };

  const server = createServer(async (request, response) => {
    const host = String(request.headers[AS] ?? "");
    const url = new URL(request.url ?? "/", "http://localhost");
    fake.asked.push(`${host} ${request.method} ${url.pathname}`);
    const body = new URLSearchParams(await read(request));
    if (url.pathname === "/openid/login" && request.method === "POST") {
      // Steam confirms an answer once, and only word for word.
      const sig = body.get("openid.sig") ?? "";
      const isValid = body.get("openid.mode") === "check_authentication" && signatures.get(sig) === signedPart(body);
      signatures.delete(sig);
      return response.end(`ns:${OPENID}\nis_valid:${isValid}\n`);
    }
    if (url.pathname === "/token" || url.pathname === "/api/oauth2/token") return token(request, response, body, host);
    if (decodeURIComponent(url.pathname) === "/api/users/@me") {
      const person = tokens.get(String(request.headers.authorization).replace("Bearer ", ""));
      return person ? send(response, 200, discordSays(person)) : send(response, 401, { message: "401: Unauthorized" });
    }
    return send(response, 404, {});
  });

  const token = (request: IncomingMessage, response: ServerResponse, body: URLSearchParams, host: string) => {
    const [name, password] = Buffer.from(String(request.headers.authorization ?? "").replace("Basic ", ""), "base64").toString().split(":");
    const isOurs = (body.get("client_id") ?? name) === secrets.clientId && (body.get("client_secret") ?? password) === secrets.clientSecret;
    const known = codes.get(body.get("code") ?? "");
    codes.delete(body.get("code") ?? "");
    const verifier = body.get("code_verifier");
    const isSameBrowser = !known?.challenge || (verifier !== null && createHash("sha256").update(verifier).digest("base64url") === known.challenge);
    if (!isOurs || !known || known.address !== body.get("redirect_uri") || !isSameBrowser) return send(response, 400, { error: "invalid_grant" });
    const accessToken = secret();
    tokens.set(accessToken, known.person);
    return send(response, 200, { access_token: accessToken, refresh_token: secret(), token_type: "Bearer", expires_in: 3600, scope: "openid email", ...(host === "oauth2.googleapis.com" && { id_token: jwt(googleSays(known.person, secrets.clientId)) }) });
  };

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: FakeWays = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    visitor: null,
    asked: [],
    forge: null,
    nonce: null,
    visit: (address) => {
      const { hostname, searchParams } = new URL(address);
      return comeBack(hostname, searchParams);
    },
    takeOver: () => takeOver(fake.url),
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
  return fake;
}

/** From here on this program asks the server at `url` whenever it means Google, Discord or Steam. The app itself knows nothing of it. */
export function takeOver(url: string): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const request = new Request(input, init);
    const { hostname, pathname, search } = new URL(request.url);
    if (!(PLAYS as readonly string[]).includes(hostname)) return real(input, init);
    const headers = new Headers(request.headers);
    headers.set(AS, hostname);
    return real(new URL(pathname + search, url), { ...init, method: request.method, headers, body: init?.body ?? request.body, ...(request.body && { duplex: "half" }) } as RequestInit);
  };
  return () => {
    globalThis.fetch = real;
  };
}

/** What a question has to have. The real ones refuse one without it, too. */
function given(query: URLSearchParams, name: string): string {
  const value = query.get(name);
  if (value === null) throw new Error(`The question has no ${name}.`);
  return value;
}

const discordSays = ({ id, email = "", isConfirmed = false }: MadeUpPerson) => ({
  id, username: "made-up-name", global_name: "Made-up Name", avatar: "0123456789abcdef", discriminator: "0", email: email || null, verified: isConfirmed,
});
const googleSays = ({ id, email, isConfirmed = false }: MadeUpPerson, site: string) => ({
  iss: "https://accounts.google.com", aud: site, sub: id, email, email_verified: isConfirmed, name: "Made-up Name", picture: "https://made-up.invalid/face.jpg", iat: seconds(), exp: seconds() + 3600,
});

const signedPart = (answer: URLSearchParams) => (answer.get("openid.signed") ?? "").split(",").map((name) => `${name}:${answer.get(`openid.${name}`)}`).join("\n");
const seconds = () => Math.floor(Date.now() / 1000);
const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const jwt = (says: unknown) => `${part({ alg: "RS256", typ: "JWT" })}.${part(says)}.${randomBytes(32).toString("base64url")}`;
const send = (response: ServerResponse, status: number, body: unknown) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

async function read(request: IncomingMessage): Promise<string> {
  let text = "";
  for await (const chunk of request) text += String(chunk);
  return text;
}
