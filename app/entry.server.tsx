import { listRevision } from "./share/prepare.server.ts";
import { SharedTags } from "./share/tags.ts";
import share from "./share.png?url";
import { sharedPicture, sharedGame, sharedRevision } from "./share/address.server.ts";
import { randomBytes } from "node:crypto";
import { PassThrough } from "node:stream";
import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import { type RenderToPipeableStreamOptions, renderToPipeableStream } from "react-dom/server";
import { createContext, type EntryContext, type HandleErrorFunction, isRouteErrorResponse, type RouterContextProvider, ServerRouter } from "react-router";
import { homeAddress } from "../core/config.ts";
import { isPassing } from "../core/db/client.ts";
import { ERRORS_ORIGIN } from "../core/errors-config.ts";
import { errorsEnabled, reportServerError } from "../core/errors.ts";
import { LANGUAGE } from "../core/language.ts";
import { logFailure } from "../core/log.ts";
import { currentRequestId, newRequestId } from "../core/request-id.ts";
import { TRY_AGAIN_AFTER } from "./crowd.server";
import { Nonce, policyFor, RequestId } from "./policy.ts";
import { Counted, countsVisits, VISITS } from "./visits.tsx";
import { slogan } from "./texts/pages.ts";

/** Milliseconds for what a page sends after its first part. */
export const streamTimeout = 5_000;

/** Whether the database is too slow or away. When the page for errors is made, React Router has hidden what it was. */
const isAway = createContext(false);

/** React Router's own would log the whole error, with the games or the address that somebody asked for. */
export const handleError: HandleErrorFunction = (error, { request, context }) => {
  if (isRouteErrorResponse(error) && error.status < 500) return;
  if (isPassing(error)) context.set(isAway, true);
  if (!request.signal.aborted) {
    const actual = isRouteErrorResponse(error) ? (error as { error?: unknown }).error : error;
    logFailure("An answer", actual);
    reportServerError(actual, {
      part: "site",
      language: LANGUAGE,
      rid: currentRequestId() ?? request.headers.get("x-request-id") ?? undefined,
      request: { url: request.url, method: request.method, userAgent: request.headers.get("user-agent") },
    });
  }
};

/** As React Router does it by itself, with a word for the scripts, and 503 for what passes. */
export default function handleRequest(request: Request, asked: number, headers: Headers, page: EntryContext, context: RouterContextProvider): Response | Promise<Response> {
  const nonce = randomBytes(16).toString("base64");
  const rid = currentRequestId() ?? request.headers.get("x-request-id") ?? newRequestId();
  const home = homeAddress();
  const isCounted = countsVisits(home);
  const picture = home && asked === 200 ? sharedPicture(new URL(request.url), context.get(sharedGame), context.get(sharedRevision) ?? listRevision()) : null;
  const tags = home && <>
    <meta property="og:image" content={home + (picture?.path ?? share)} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content={picture?.alt ?? slogan} />
    <meta name="twitter:card" content="summary_large_image" />
  </>;
  headers.set("Content-Type", "text/html; charset=utf-8");
  // app/serve.ts has written it already, and would send it twice.
  if (!currentRequestId()) headers.set("X-Request-Id", rid);
  headers.set("Content-Security-Policy", policyFor(nonce, { isDev: import.meta.env.DEV, visits: isCounted ? VISITS : null, errors: isCounted && errorsEnabled() ? ERRORS_ORIGIN : null }));
  const status = asked === 500 && context.get(isAway) ? 503 : asked;
  if (status === 503 && !headers.has("Retry-After")) headers.set("Retry-After", String(TRY_AGAIN_AFTER));
  if (request.method === "HEAD") return new Response(null, { status, headers });

  return new Promise((resolve, reject) => {
    let hasBegun = false;
    // A search engine gets the page in one piece.
    const ready = isbot(request.headers.get("user-agent")) ? "onAllReady" : "onShellReady";
    const options: RenderToPipeableStreamOptions = {
      nonce,
      [ready]() {
        hasBegun = true;
        const body = new PassThrough({
          final(done) {
            clearTimeout(timer);
            done();
          },
        });
        pipe(body);
        resolve(new Response(createReadableStreamFromReadable(body), { status, headers }));
      },
      onShellError: reject,
      onError(error) {
        // Before that, React Router hears of it and makes the page for errors.
        if (hasBegun) {
          logFailure("The rest of a page", error);
          reportServerError(error, {
            part: "site",
            language: LANGUAGE,
            rid,
            request: { url: request.url, method: request.method, userAgent: request.headers.get("user-agent") },
          });
        }
      },
    };
    const { pipe, abort } = renderToPipeableStream(
      <Nonce value={nonce}>
        <RequestId value={rid}>
          <Counted value={isCounted}>
            <SharedTags value={tags}>
              <ServerRouter context={page} url={request.url} nonce={nonce} />
            </SharedTags>
          </Counted>
        </RequestId>
      </Nonce>,
      options,
    );
    const timer = setTimeout(abort, streamTimeout + 1000);
  });
}
