import { inCommon } from "../core/in-common.ts";

/** Bytes for an ordinary request. Only an explicit library upload can be larger. */
export const MOST_BYTES = 1_000_000;
/** Even a fully escaped password and email together take less than 4 KB. */
export const FORM_BYTES = 16_384;
export const JSON_BYTES = {
  "taste/:what": 400_000,
  "feel/atlas/:id": 2048,
  "account/list": 200_000,
  "report-list": 256,
  "account/collections": 1_000_000,
  "account/leave": 1_000,
  mcp: 65_536,
  "oauth/register": 16_384,
  "oauth/token": 16_384,
  "oauth/answer": 16_384,
  "planet/covers": 4_000,
  "computer/:what": 64,
};

// Up to 50,000 compact triples plus the ordinary list changes.
export const LIBRARY_BYTES = 2_500_000;
export const listBytes = (headers: Headers) => headers.get("x-goodplay-library") === "1" ? LIBRARY_BYTES : JSON_BYTES["account/list"];

export function limitFor(route: string, headers: Headers): number | undefined {
  if (route === "steam-games") return 0; // Both presses use headers alone.
  if (route === "account/list") return listBytes(headers);
  if (Object.hasOwn(JSON_BYTES, route)) return JSON_BYTES[route as keyof typeof JSON_BYTES];
  if (["sign-in", "sign-up", "sign-in/mail", "account"].includes(route)) return FORM_BYTES;
}

export const tooLarge = (most: number) => new Response(null, { status: most === FORM_BYTES || most === MOST_BYTES ? 413 : 400 });

// Only the request owns these bytes. A route called directly still reads its own stream.
const received = new WeakMap<Request, Request>();
export const withBody = (request: Request) => received.get(request) ?? request;

/** Only bytes that have arrived count. An advertised length reserves nothing. */
const WAITING_BYTES = 64_000_000;
const { waiting, all } = inCommon("bodies", () => ({ waiting: new Map<string, number>(), all: { held: 0 } }));

/** Read once before joining the line. Cancelling the reader closes the incoming connection. */
export async function receive(request: Request, most: number, longest: number, network: string, forOne: number): Promise<Response | 429 | 503 | null> {
  const count = waiting.get(network) ?? 0;
  if (count >= forOne) return 429;
  const reader = request.body?.getReader();
  if (!reader) return null;
  waiting.set(network, count + 1);
  let bytes = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    void reader.cancel().catch(() => {});
  };
  const timer = setTimeout(stop, longest);
  request.signal.addEventListener("abort", stop, { once: true });
  try {
    const pieces: Uint8Array[] = [];
    if (request.signal.aborted) stop();
    for (;;) {
      const { done, value } = await reader.read();
      if (stopped) return new Response(null, { status: 408 });
      if (done) break;
      if (bytes + value.byteLength > most) {
        stop();
        return tooLarge(most);
      }
      // Cancelling here would destroy the socket before it could carry the refusal.
      if (all.held + value.byteLength > WAITING_BYTES) return 503;
      all.held += value.byteLength;
      bytes += value.byteLength;
      pieces.push(value);
    }
    received.set(request, new Request(request, { body: Buffer.concat(pieces) }));
    return null;
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    all.held -= bytes;
    const left = (waiting.get(network) ?? 1) - 1;
    if (left) waiting.set(network, left);
    else waiting.delete(network);
    reader.releaseLock();
    clearTimeout(timer);
    request.signal.removeEventListener("abort", stop);
  }
}
