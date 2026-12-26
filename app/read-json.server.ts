import { withBody } from "./body.ts";

/**
 * The JSON in the body of a request. Null when there is none, when it is
 * broken, or when it has more than `most` bytes. It is read piece by piece and
 * dropped at the limit, because the length in the header can be missing or wrong,
 * and one request must not fill the memory.
 */
export async function readJson(request: Request, most: number): Promise<unknown> {
  const text = await readBody(request, most);
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export async function readBody(request: Request, most: number): Promise<string | null> {
  const body = withBody(request).body;
  if (!body || Number(request.headers.get("content-length") ?? 0) > most) return null;
  const pieces: Uint8Array[] = [];
  let bytes = 0;
  try {
    for await (const piece of body) {
      bytes += piece.length;
      if (bytes > most) return null;
      pieces.push(piece);
    }
    return Buffer.concat(pieces).toString();
  } catch {
    return null;
  }
}
