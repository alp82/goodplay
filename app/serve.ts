import type { ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequestHandler } from "@react-router/express";
import compression from "compression";
import express, { type ErrorRequestHandler, type Express, type Request, type RequestHandler, type Response } from "express";
import type { ServerBuild } from "react-router";
import type { Post } from "../core/accounts/index.ts";
import { clientFolders, partOf, shareFiles } from "../core/builds.ts";
import { homeAddress, loadEnv, picturesFolder, planetFolder } from "../core/config.ts";
import { type Language, LANGUAGES, rootOf } from "../core/language.ts";
import { reportServerError } from "../core/errors.ts";
import { formatStructured, logFailure, logLine } from "../core/log.ts";
import { currentRequestId, newRequestId, withRequestId } from "../core/request-id.ts";
import { PICTURES } from "../core/pictures/address.ts";
import { PLANET } from "../core/planet/address.ts";
import { PLANET_HEADERS } from "../core/planet/sheets.ts";
import { noteAsked, PICTURE_HEADERS } from "../core/pictures/index.ts";
import { NETWORK_HEADER } from "./account/network.ts";
import { type InFront, readInFront, whoAsks } from "./account/visitor.ts";
import { LIBRARY_BYTES, MOST_BYTES } from "./body.ts";
import { choiceCookie, languageFor } from "./language-choice.ts";

/** The longest address that a page of ours makes has far less than this, and a log line stays a line. */
const LONGEST_PATH = 200;

/** What a connection may take before it is closed. Somebody who sends a letter a second holds one for good otherwise. */
const CONNECTIONS = { headersTimeout: 10_000, requestTimeout: 30_000, connectionsCheckingInterval: 2_000, maxHeaderSize: 16_384 };
/** Of those that ask us directly. A proxy in front of us keeps a few and uses them for everybody. */
const MOST_CONNECTIONS = 2_000;
/** Longer than the proxy keeps an unused connection, or it sends somebody's request into one that we are just closing. */
const KEPT_OPEN_FOR_PROXY = 130_000;

export interface ServeOptions {
  /**
   * Finds the folders with the browser's files: of this version first, and then of the others. Pages of those before may
   * still be open, and one that comes after shares the visitors with this one for a while. So it is asked again.
   */
  assets: string | (() => string[]);
  /** Who stands in front of us and says who asks. Without this nobody is believed. */
  inFront?: InFront;
  /** The https address that people know. A proxy in front of us ends the encryption, so a request itself says "http". */
  home?: string | null;
  /** The folder with the pictures that we have already. */
  pictures?: string;
  /** The folder with the parts of the planet. */
  planet?: string;
  log?: (line: string) => void;
}

/**
 * The server of the finished site, with a build for each language. It differs from `react-router-serve` in
 * what matters once people have accounts: its log has no search and no code from
 * Google in it, and the pages learn which network a request comes from, so that
 * tries can be counted.
 */
export function serveSite(builds: Record<Language, ServerBuild>, { assets, inFront = { proxyHeader: null }, home = null, pictures = picturesFolder(), planet = planetFolder(), log = logLine }: ServeOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  // Only the container itself. A full line for pages says nothing about whether this process answers.
  app.get("/live", (request, response) => {
    const local = request.socket.remoteAddress === "127.0.0.1" || request.socket.remoteAddress === "::ffff:127.0.0.1";
    response.set("Cache-Control", "no-store").status(local ? 204 : 404).end();
  });
  app.use(compression());
  app.use((request, response, next) => {
    response.set({
      "X-Content-Type-Options": "nosniff",
      // The Steam return sets no-referrer itself. The router appends headers.
      ...(!/^(\/de)?\/steam-games\/?$/i.test(request.path) && { "Referrer-Policy": "strict-origin-when-cross-origin" }),
      // For the names below ours as well, so that nobody can answer for one of them without encryption.
      ...(home && { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }),
    });
    next();
  });
  const find = typeof assets === "string" ? () => [assets] : assets;
  app.use("/assets", filesOfAll(find));
  app.use(express.static(find()[0]!, { index: false, redirect: false }));
  app.use(PICTURES, picturesFrom(pictures));
  app.use(PLANET, express.static(join(planet, "files"), { index: false, redirect: false, cacheControl: false, setHeaders: (response) => void response.set(PLANET_HEADERS) }));

  app.use(oneLineEach(log));
  // A file that no version has yet. Making a whole page for that would be a waste, and nobody in between may keep the answer.
  app.use("/assets", (_request, response) => void response.set("Cache-Control", "no-store").sendStatus(404));
  app.use((request, response, next) => {
    request.headers[NETWORK_HEADER] = whoAsks(request, inFront);
    // The same address shows another page to somebody who is signed in, and always the same picture.
    if (!isPicture(request)) response.vary("Cookie, Accept-Language");
    const { method } = request;
    if (method === "GET" || method === "HEAD") return next();
    if (method === "OPTIONS" && !request.headers["transfer-encoding"] && !request.headers["content-length"] && ["/health", "/robots.txt"].includes(request.path)) return next();
    if (request.headers["content-length"] === undefined) return void response.sendStatus(411);
    const limit = /^(\/de)?\/account\/list$/.test(request.path) && request.headers["x-goodplay-library"] === "1" ? LIBRARY_BYTES : MOST_BYTES;
    if (Number(request.headers["content-length"]) > limit) return void response.sendStatus(413);
    next();
  });
  app.use(inTheirLanguage(home));
  const pagesOf = (one: ServerBuild) => createRequestHandler({ build: { ...one, ...(home && { allowedActionOrigins: [new URL(home).host] }) }, mode: "production" });
  // Between pages the browser asks for the start page of a language at "/de.data".
  for (const language of LANGUAGES) if (rootOf(language)) app.all([rootOf(language), `${rootOf(language)}.data`, `${rootOf(language)}/{*splat}`], pagesOf(builds[language]));
  app.all("/{*splat}", pagesOf(builds.en));
  app.use(answerFailure);
  return app;
}

/** Opens a page in the language that somebody chose or that their browser likes best, before any of it is made. No browser and nothing in between keeps where that led. */
const inTheirLanguage = (home: string | null): RequestHandler => (request, response, next) => {
  const { method, path, headers, originalUrl } = request;
  const { isPage, to, chose } = languageFor({ method, path, search: /\?.*$/s.exec(originalUrl)?.[0] ?? "", headers });
  if (isPage) response.vary("Sec-Fetch-Site, Referer");
  if (chose) response.append("Set-Cookie", choiceCookie(chose, home !== null));
  if (to) return void response.set("Cache-Control", "no-store").redirect(302, to);
  next();
};

/** Milliseconds. Anybody can ask for files that don't exist, as often as they like. A new version is there for longer before it gets its first visitor. */
const LOOK_AGAIN_AFTER = 1_000;

/** The browser's files of every version. When none has one, it looks whether another version has come. */
function filesOfAll(find: () => string[]): RequestHandler {
  const filesIn = (folder: string) => express.static(join(folder, "assets"), {
    immutable: true, maxAge: "1y", index: false, redirect: false,
    setHeaders(response, file) {
      // This is also the fallback that appears in link previews.
      if (/^share-[\w-]+\.png$/.test(basename(file))) response.setHeader("Cache-Control", "public, max-age=10");
    },
  });
  let known = new Map(find().map((folder) => [folder, filesIn(folder)]));
  let lookedAt = performance.now();
  return (request, response, next) => {
    const tryAll = ([first, ...others]: RequestHandler[], none: () => void): void => {
      if (!first) return none();
      void first(request, response, (error?: unknown) => (error ? next(error) : tryAll(others, none)));
    };
    const tried = known;
    tryAll([...tried.values()], () => {
      if (performance.now() - lookedAt >= LOOK_AGAIN_AFTER) {
        lookedAt = performance.now();
        known = new Map(find().map((folder) => [folder, known.get(folder) ?? filesIn(folder)]));
      }
      tryAll([...known].filter(([folder]) => !tried.has(folder)).map(([, files]) => files), next);
    });
  };
}

const GERMAN = rootOf("de");
const isPicture = ({ path }: Request) => path.startsWith("/share/") || path.startsWith(`${GERMAN}/share/`) || path.startsWith(`${PICTURES}/`) || path.startsWith(`${PLANET}/`);

/** Most pictures go out here, without a page, a database or a place in a line. The others go on to `routes/picture.ts`, which fetches them. */
const picturesFrom = (folder: string): RequestHandler => express.static(folder, {
  index: false, redirect: false, cacheControl: false,
  setHeaders: (response, file, stats) => {
    response.set(PICTURE_HEADERS);
    noteAsked(file, stats);
  },
});

/** Below these stands which words somebody has opened. */
const WITH_WORDS = /^\/+((?:de\/+)?(?:feel|planet\/+words))(?![\w-])/i;
const withoutWords = (path: string) => {
  if (/^\/+(?:de\/+)?(shared-list|share\/+list)(?:\/|$)/i.test(path)) return "/shared-list";
  const found = WITH_WORDS.exec(path)?.[1];
  return found ? `/${found.toLowerCase().replace(/\/+/g, "/")}` : path.slice(0, LONGEST_PATH);
};

/**
 * Only the path, and of the words that somebody has opened not even that. What
 * they search for, and what Google sends them back with, stands behind it. "left" means that somebody didn't wait for the answer.
 */
const oneLineEach = (log: (line: string) => void): RequestHandler => (request, response, next) => {
  const start = performance.now();
  const { method, path } = request;
  // A page brings a hundred of them along. What is wrong with them says `core/pictures/`.
  if (isPicture(request)) return next();
  const rid = newRequestId();
  request.headers["x-request-id"] = rid;
  response.setHeader("X-Request-Id", rid);
  response.on("close", () => {
    const cleanPath = withoutWords(path);
    const status: number | "left" = response.writableFinished ? response.statusCode : "left";
    const ms = Math.round(performance.now() - start);
    const msg = `${method} ${cleanPath} ${status} ${ms} ms ${rid}`;
    log(formatStructured({ part: "site", rid, method, path: cleanPath, status, ms, msg }));
  });
  withRequestId(rid, next);
};

/** Express would write the whole error into the log, with the address and what stands behind it. */
const answerFailure: ErrorRequestHandler = (error: unknown, request: Request, response: Response, _next) => {
  const status = (error as { status?: number }).status ?? 500;
  if (status >= 500) {
    logFailure("An answer", error);
    reportServerError(error, {
      part: "site",
      rid: currentRequestId() ?? (typeof request.headers["x-request-id"] === "string" ? request.headers["x-request-id"] : undefined),
      request: { url: request.originalUrl || request.url, method: request.method, userAgent: request.headers["user-agent"] },
    });
  }
  if (response.headersSent) response.destroy();
  else response.sendStatus(status);
};

function listen(app: Express, { host, port, isBehindProxy }: { host: string; port: number; isBehindProxy: boolean }): Promise<Server> {
  const server = createServer({ ...CONNECTIONS, ...(isBehindProxy && { keepAliveTimeout: KEPT_OPEN_FOR_PROXY }) }, app);
  if (!isBehindProxy) server.maxConnections = MOST_CONNECTIONS;
  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen({ host, port }, () => done(server));
  });
}

/** How often the server says that it is still well, in milliseconds. `cli/serve.ts` listens. */
const BEAT = 2_000;

/** After the last request the drawing process has nothing to save. Only the server writes the finished JPEG, by atomic rename. */
function stopDrawing() {
  const child = (globalThis as { goodplayDrawing?: ChildProcess }).goodplayDrawing;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  return new Promise<void>((done) => {
    child.once("exit", () => done());
    if (!child.kill("SIGKILL")) done();
  });
}

const buildIn = async (folder: string) => (await import(pathToFileURL(join(folder, "server/index.js")).href)) as ServerBuild;

async function run(): Promise<void> {
  // The imports above have read it already, so it can't be set here.
  if (process.env.NODE_ENV !== "production") throw new Error("Start the site with: npm start");
  loadEnv();
  const { env } = process;
  const folder = resolve(process.argv[2] ?? "");
  if (!existsSync(join(folder, "server/index.js"))) throw new Error("There is no build yet. Make one with: npm run build");
  const shared = env.GOODPLAY_SHARED_FILES || null;
  if (shared) shareFiles(shared, folder);
  const builds = { en: await buildIn(folder), de: await buildIn(partOf(folder, "de")) };
  const [host, port] = [env.HOST ?? "127.0.0.1", Number(env.PORT ?? 15470)];
  const inFront = readInFront(env);
  const home = homeAddress();
  const app = serveSite(builds, { assets: () => clientFolders(folder, shared), inFront, home });
  const server = await listen(app, { host, port, isBehindProxy: inFront.proxyHeader !== null });
  logLine(`GoodPlay ${basename(folder)} is on http://${host === "127.0.0.1" ? "localhost" : host}:${port}`);
  process.send?.("ready");
  // Without whoever started it, nobody would ever tell it to stop.
  // The hard deadline and a lost supervisor can bypass finish(). Send the signal synchronously even then.
  process.once("exit", stopDrawing);
  process.once("disconnect", () => process.exit(1));
  if (process.connected) setInterval(() => process.connected && process.send?.("beat"), BEAT);

  // Somebody may be waiting for a mail that hasn't gone out yet. The database connections would keep the process for good.
  const post = () => (globalThis as { goodplayAccounts?: { post: Post | null } }).goodplayAccounts?.post;
  const finish = async () => {
    await Promise.all([post()?.done(), stopDrawing()]);
    process.exit();
  };
  let isEnding = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      if (isEnding) return;
      isEnding = true;
      post()?.hurry();
      // The supervisor allows twelve seconds, including the last requests.
      setTimeout(() => {
        logLine("Shutdown timed out. Requests or mail may be unfinished.");
        process.exit(1);
      }, 10_000).unref();
      server.close(() => void finish());
    });
  }
}

if (import.meta.main) await run();
