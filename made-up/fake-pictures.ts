import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakePictures {
  /** For `GOODPLAY_PICTURES_FROM`. */
  url: string;
  /** Every request, in order: "GET cover_big/co1". */
  asked: string[];
  /** "cover_big/co1" for the pictures that it doesn't have. */
  gone: Set<string>;
  /** What it answers instead of any picture, or how long it takes. */
  instead: { status?: number; body?: string; after?: number } | null;
  close(): Promise<void>;
}

/** So many bytes has each picture. */
export const MADE_UP_BYTES = 1_000;

/** Something that begins like a picture. Nobody looks at it. */
const picture = (name: string): Buffer => {
  const bytes = Buffer.alloc(MADE_UP_BYTES, name);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
};

/** Answers like IGDB's server for pictures. */
export async function startFakePictures(): Promise<FakePictures> {
  const server = createServer((request, response) => {
    const name = /^\/t_(.+)\.jpg$/.exec(request.url ?? "")?.[1] ?? "";
    fake.asked.push(`${request.method} ${name}`);
    const { status = 200, body, after = 0 } = fake.instead ?? {};
    setTimeout(() => {
      if (fake.gone.has(name)) return response.writeHead(404).end("Not Found");
      if (status !== 200) return response.writeHead(status).end();
      return response.writeHead(200, { "content-type": "image/jpeg" }).end(body ?? picture(name));
    }, after);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: FakePictures = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    asked: [],
    gone: new Set(),
    instead: null,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return fake;
}
