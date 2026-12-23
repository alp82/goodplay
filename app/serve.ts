import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequestHandler } from "@react-router/express";
import compression from "compression";
import express, { type Express } from "express";
import type { ServerBuild } from "react-router";
import type { Post } from "../core/accounts/index.ts";
import { loadEnv } from "../core/config.ts";
import { logLine } from "../core/log.ts";
import { NETWORK_HEADER } from "./account/network.ts";

/** No form and no list is bigger. */
const MOST_BYTES = 1_000_000;

export interface ServeOptions {
  /** Where the browser's files are. */
  assets: string;
  /** The header in which a proxy in front of us says who asks. Without one, nobody else is believed. */
  proxyHeader?: string | null;
  /** The https address that people know. A proxy in front of us ends the encryption, so a request itself says "http". */
  home?: string | null;
  log?: (line: string) => void;
}

/**
 * The server of the finished site. It differs from `react-router-serve` in
 * what matters once people have accounts: its log has no search and no code from
 * Google in it, and the pages learn which network a request comes from, so that
 * tries can be counted.
 */
export function serveSite(build: ServerBuild, { assets, proxyHeader = null, home = null, log = logLine }: ServeOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(compression());
  app.use((_request, response, next) => {
    response.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      // Nobody can lay the page under one of their own and have somebody press "Delete".
      "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
      // For the names below ours as well, so that nobody can answer for one of them without encryption.
      ...(home && { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }),
    });
    next();
  });
  app.use("/assets", express.static(join(assets, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express.static(assets));

  app.use((request, response, next) => {
    const start = performance.now();
    // Only the path. What somebody searches for, and what Google sends them back with, stands behind it.
    const { method, path } = request;
    response.on("finish", () => log(`${method} ${path} ${response.statusCode} ${Math.round(performance.now() - start)} ms`));
    const said = proxyHeader ? request.headers[proxyHeader.toLowerCase()] : null;
    request.headers[NETWORK_HEADER] = (typeof said === "string" ? said.split(",").at(-1)!.trim() : request.socket.remoteAddress) ?? "";
    // The same address shows another page to somebody who is signed in.
    response.vary("Cookie");
    if (method === "GET" || method === "HEAD") return next();
    if (request.headers["content-length"] === undefined) return void response.sendStatus(411);
    if (Number(request.headers["content-length"]) > MOST_BYTES) return void response.sendStatus(413);
    next();
  });
  app.all("/{*splat}", createRequestHandler({ build: { ...build, ...(home && { allowedActionOrigins: [new URL(home).host] }) }, mode: "production" }));
  return app;
}

if (import.meta.main) {
  // The imports above have read it already, so it can't be set here.
  if (process.env.NODE_ENV !== "production") throw new Error("Start the site with: npm start");
  loadEnv();
  const folder = resolve(process.argv[2] ?? "build");
  if (!existsSync(join(folder, "server/index.js"))) throw new Error("There is no build yet. Make one with: npm run build");
  const build = (await import(pathToFileURL(join(folder, "server/index.js")).href)) as ServerBuild;
  const [host, port] = [process.env.HOST ?? "127.0.0.1", Number(process.env.PORT ?? 15470)];
  const app = serveSite(build, { assets: join(folder, "client"), proxyHeader: process.env.GOODPLAY_PROXY_HEADER?.trim() || null, home: process.env.GOODPLAY_URL?.trim().startsWith("https://") ? process.env.GOODPLAY_URL.trim() : null });
  const server = app.listen(port, host, (error) => {
    if (error) throw error;
    logLine(`Goodplay is on http://${host === "127.0.0.1" ? "localhost" : host}:${port}`);
  });
  // Somebody may be waiting for a mail that hasn't gone out yet. The database connections would keep the process for good.
  const finish = async () => {
    await (globalThis as { goodplayAccounts?: { post: Post | null } }).goodplayAccounts?.post?.done();
    process.exit();
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => server.close(finish));
}
