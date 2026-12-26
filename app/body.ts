/** Bytes. No form and no list is bigger. */
export const MOST_BYTES = 1_000_000;
export const JSON_BYTES = {
  "taste/:what": 400_000,
  "account/list": 200_000,
  "account/leave": 1_000,
  "planet/covers": 4_000,
};

export const tooLarge = (most: number) => new Response(null, { status: most === MOST_BYTES ? 413 : 400 });

// Only the request owns these bytes. A route called directly still reads its own stream.
const received = new WeakMap<Request, Request>();
export const withBody = (request: Request) => received.get(request) ?? request;

/** Read once before joining the line. Cancelling the reader closes the incoming connection. */
export async function receive(request: Request, most: number, longest: number): Promise<Response | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    void reader.cancel().catch(() => {});
  };
  const timer = setTimeout(stop, longest);
  request.signal.addEventListener("abort", stop, { once: true });
  try {
    const pieces: Uint8Array[] = [];
    let bytes = 0;
    if (request.signal.aborted) stop();
    for (;;) {
      const { done, value } = await reader.read();
      if (stopped) return new Response(null, { status: 408 });
      if (done) break;
      bytes += value.byteLength;
      if (bytes > most) {
        stop();
        return tooLarge(most);
      }
      pieces.push(value);
    }
    received.set(request, new Request(request, { body: Buffer.concat(pieces) }));
    return null;
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", stop);
  }
}
