import { randomBytes } from "node:crypto";
import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, vi } from "vitest";
import { catalogStamp } from "../../core/db/migrate.ts";
import type { Database } from "../../core/db/client.ts";
import { type Language, languageOf } from "../../core/language.ts";
import { NO_CHANGES } from "../../core/taste/changes.ts";
import type { ListAnswer, ListQuestion } from "../../core/taste/changes.ts";
import { type FakeMailbox, startFakeMailbox } from "../../made-up/fake-mailbox.ts";
import { type FakeWays, type MadeUpPerson, startFakeWays } from "../../made-up/fake-ways.ts";
import { addressOfSite } from "./database.ts";
import { letGo } from "./pages.ts";

export const HOME = "http://localhost:15470";
const CLIENT = { clientId: "made-up-client", clientSecret: "made-up-client-secret" };

export interface Site {
  sql: Database;
  ways: FakeWays;
  box: FakeMailbox;
  /** Somebody at a browser of their own, in a network of their own. */
  browser(network?: string): Browser;
  handle(request: Request): Promise<Response>;
  build: ServerBuild;
}

let networks = 0;
const nextNetwork = () => `203.0.${113 + (networks >> 8)}.${networks++ & 255}`;
let people = 0;
/** An address that nobody else in the tests has. */
export const newAddress = (name = "somebody") => `${name}-${++people}@example.com`;
export const newNumber = () => `7656119${String(++people).padStart(10, "0")}`;

/** The real routes, with a made-up Google, Discord, Steam and mailbox around them. With `inGerman` the other language lies below /de, in the same process, as on a server. */
export async function openSite(sql: Database, { inGerman = false } = {}): Promise<Site> {
  const [ways, box] = await Promise.all([startFakeWays(CLIENT), startFakeMailbox()]);
  const giveBack = ways.takeOver();
  Object.assign(process.env, {
    DATABASE_URL: await addressOfSite(sql), GOODPLAY_CONNECTIONS: "4", GOODPLAY_SECRET: randomBytes(32).toString("hex"),
    GOOGLE_CLIENT_ID: CLIENT.clientId, GOOGLE_CLIENT_SECRET: CLIENT.clientSecret, DISCORD_CLIENT_ID: CLIENT.clientId, DISCORD_CLIENT_SECRET: CLIENT.clientSecret,
    SMTP_URL: box.url, MAIL_FROM: "GoodPlay <hello@goodplay.example>", GOODPLAY_URL: "",
  });
  const vites: ViteDevServer[] = [];
  const buildIn = async (language: Language) => {
    process.env.GOODPLAY_LANGUAGE = language;
    const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
    vites.push(vite);
    return (await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild;
  };
  afterAll(async () => {
    giveBack();
    await letGo();
    await Promise.all([...vites.map((vite) => vite.close()), ways.close(), box.close()]);
  });
  const build = await buildIn("en");
  const [english, german] = [createRequestHandler(build), inGerman ? createRequestHandler(await buildIn("de")) : null];
  const handle = (request: Request) => (german && languageOf(new URL(request.url).pathname) === "de" ? german : english)(request);
  const catalog = await catalogStamp(sql);
  const page = (request: Request) => {
    if (!request.headers.has("x-goodplay-catalog")) request.headers.set("x-goodplay-catalog", catalog);
    return handle(request);
  };
  return { sql, ways, box, handle, build, browser: (network = nextNetwork()) => new Browser({ handle: page, ways, box }, network) };
}

/** A browser with its cookies, which goes where it is sent. It does what a real one does, and nothing that only a script could. */
export class Browser {
  readonly cookies = new Map<string, string>();
  readonly network: string;
  readonly #site: Pick<Site, "handle" | "ways" | "box">;

  constructor(site: Pick<Site, "handle" | "ways" | "box">, network: string) {
    [this.#site, this.network] = [site, network];
  }

  async send(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers({ host: new URL(HOME).host, "x-goodplay-network": this.network, ...Object.fromEntries(new Headers(init.headers)) });
    if (this.cookies.size > 0 && !headers.has("cookie")) headers.set("cookie", [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "));
    const response = await this.#site.handle(new Request(new URL(path, HOME), { ...init, headers }));
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (/max-age=0/i.test(cookie) || value === "") this.cookies.delete(name!);
      else this.cookies.set(name!, value!);
    }
    return response;
  }

  get = (path: string) => this.send(path);
  /** Sends a form, as somebody does who presses a button on the page. The one of an account says whose it is. */
  press = async (path: string, fields: Record<string, string>, headers: Record<string, string> = {}) => {
    const all = path === "/account" ? { account: (await this.account()) ?? "nobody", ...fields } : fields;
    return this.send(path, { method: "POST", body: new URLSearchParams(all), headers: { origin: HOME, "sec-fetch-site": "same-origin", ...headers } });
  };
  json = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    this.send(path, { method: "POST", body: JSON.stringify(body), headers: { origin: HOME, "content-type": "application/json", ...headers } });

  /** Goes to Google, Steam or Discord as `person`. Gives the address that they are sent back to. */
  async goTo(way: "google" | "steam" | "discord", person: MadeUpPerson | null, { page = "/sign-in", fields = { do: way } as Record<string, string> } = {}): Promise<string> {
    const left = await this.press(page, fields);
    if (left.status !== 302) throw new Error(`Nobody was sent anywhere (${left.status}).`);
    this.#site.ways.visitor = person;
    return this.#site.ways.visit(left.headers.get("location")!);
  }
  /** Goes there and comes back. Gives the address that they end up at. */
  comeWith = async (...there: Parameters<Browser["goTo"]>): Promise<string> => (await this.get(await this.goTo(...there))).headers.get("location")!;
  connect = (way: "google" | "steam" | "discord", person: MadeUpPerson | null) => this.comeWith(way, person, { page: "/account", fields: { do: "connect", way } });

  /** Asks for a link and gives its token, from the mail. */
  async tokenFor(email: string, fields: Record<string, string> = { do: "link" }, page = "/sign-in"): Promise<string> {
    const { box } = this.#site;
    const before = new Set(box.mails);
    const answer = await this.press(page, { email, ...fields });
    if (answer.status !== 200) throw new Error(`No link was sent (${answer.status}).`);
    // Another mail may still have been on its way, such as the one that says what was connected.
    const isIt = (mail: (typeof box.mails)[number]) => !before.has(mail) && mail.to === email && LINK.test(mail.text);
    return tokenIn((await vi.waitUntil(() => box.mails.find(isIt), { timeout: 5_000, interval: 5 })).text);
  }
  /** What the page does that a link from a mail leads to. */
  open = (token: string, fields: Record<string, string> = {}) => this.press("/sign-in/mail", { token, ...fields });
  /** Signs in with a link, or makes an account. */
  async comeByMail(email: string): Promise<this> {
    const answer = await this.open(await this.tokenFor(email));
    if (answer.status !== 302) throw new Error(`The link didn't work (${answer.status}).`);
    return this;
  }

  /** Signs out, or deletes the account that the page shows. */
  leave = async (how: "out" | "delete", account?: string) => this.json("/account/leave", { do: how, account: account ?? (await this.account()) });

  /** Whose account this browser is in. */
  async account(): Promise<string | null> {
    const response = await this.ask();
    return response.status === 200 ? ((await response.json()) as ListAnswer).account : null;
  }
  ask = (question: Partial<ListQuestion> = {}) => this.json("/account/list", { account: null, since: 0, changes: NO_CHANGES, now: Date.now(), ...question });
}

const LINK = /\/sign-in\/mail#([\w-]{43})/;
export const tokenIn = (text: string) => LINK.exec(text)![1]!;
