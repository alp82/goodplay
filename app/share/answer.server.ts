import { publicList, networkOf } from "../../core/accounts/index.ts";
import { sql } from "../database.server.ts";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type ChildProcess, fork } from "node:child_process";

import { inCommon } from "../../core/in-common.ts";
import { withoutRoot } from "../../core/language.ts";
import { NETWORK_HEADER } from "../account/network.ts";
import { readAddress, version } from "./address.server.ts";
import { Kept } from "./kept.server.ts";
import { Line } from "./line.server.ts";
import { listRevision, prepare } from "./prepare.server.ts";
import { pictureNames, veiledGame } from "../texts/pages.ts";
import type { Spoken, Subject } from "./subject.ts";

const file = import.meta.env?.PROD ? new URL("./drawing.js", import.meta.url) : resolve("app/share/worker.ts");
const fallback = new Uint8Array(readFileSync("app/share.png"));
const disk = new Kept(resolve(process.env.GOODPLAY_SHARE || "shared"));
const line = inCommon("shared pictures", () => new Line(disk));

// The unbundled server can wait for this child after closing its last connection.
const drawing = globalThis as { goodplayDrawing?: ChildProcess };
const rest = inCommon("rest of drawing", (): { idle?: NodeJS.Timeout | undefined } => ({}));

/** Keep the font and the compiled drawing code between requests in a burst. */
function start() {
  const child = fork(file, [], {
    execArgv: ["--max-old-space-size=64", "--max-semi-space-size=4"],
    env: { NODE_ENV: process.env.NODE_ENV, UV_THREADPOOL_SIZE: "1" },
    serialization: "advanced", stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  child.on("error", () => child.kill());
  child.once("exit", () => {
    if (drawing.goodplayDrawing === child) drawing.goodplayDrawing = undefined;
  });
  child.unref();
  child.channel?.unref();
  return child;
}

async function draw(subject: Subject, signal: AbortSignal) {
  signal.throwIfAborted();
  clearTimeout(rest.idle);
  const child = drawing.goodplayDrawing ??= start();
  return new Promise<Buffer | null>((done) => {
    const stop = () => {
      drawing.goodplayDrawing = undefined;
      child.kill("SIGKILL");
    };
    const finish = (bytes: Buffer | null) => {
      signal.removeEventListener("abort", stop);
      child.off("message", finish);
      child.off("exit", failed);
      child.off("error", failed);
      if (drawing.goodplayDrawing === child) rest.idle = setTimeout(stop, 30_000).unref();
      done(bytes);
    };
    const failed = () => finish(null);
    child.once("message", finish);
    child.once("exit", failed);
    child.once("error", failed);
    signal.addEventListener("abort", stop, { once: true });
    child.send({ ...subject, says: { ...pictureNames, veiled: veiledGame } } satisfies Spoken);
  });
}

export async function pictureFor(request: Request) {
  const url = new URL(request.url);
  const address = readAddress(withoutRoot(url.pathname));
  if (!address || url.search || !["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 404 });
  const network = networkOf(request.headers.get(NETWORK_HEADER));
  // Check visibility even on a hit. Private text must never reach the disk cache.
  const list = address.page.kind === "list" ? await publicList(sql,address.page.token) : null;
  if (address.page.kind === "list" && (!list || version(address.key,null,Date.now(),String(list.revision)) !== address.stamp)) {
    return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
  }
  const stale = !list && address.page.kind !== "game" && version(address.key, null, Date.now(), listRevision()) !== address.stamp;
  const result = stale ? null : await line.get(url.pathname, network, async (signal) => {
    const prepared = await prepare(address, signal, list?.book);
    if (!prepared) return null;
    const bytes = await draw(prepared.subject, signal);
    return bytes && bytes.length < 300_000 ? { bytes, complete: !list && prepared.complete } : null;
  });
  return new Response(request.method === "HEAD" ? null : result ? new Uint8Array(result.bytes) : fallback, { headers: {
    "Content-Type": result ? "image/jpeg" : "image/png",
    "Cache-Control": list ? "no-store" : result?.complete ? "public, max-age=86400" : "public, max-age=10",
  } });
}
