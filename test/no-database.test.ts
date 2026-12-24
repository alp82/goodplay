import { createServer as listen } from "node:net";
import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer } from "vite";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

/** Nobody is there: the site has started before its database, or has lost it. */
let open: (path: string) => Promise<Response>;
beforeAll(async () => {
  const port = await new Promise<number>((resolve) => {
    const server = listen().listen(0, "127.0.0.1", () => {
      const { port: free } = server.address() as { port: number };
      server.close(() => resolve(free));
    });
  });
  process.env.DATABASE_URL = `postgres://goodplay:goodplay@127.0.0.1:${port}/goodplay_away`;
  vi.spyOn(console, "error").mockImplementation(() => {});
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
  afterAll(() => vite.close());
  const handle = createRequestHandler((await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild);
  open = (path) => handle(new Request(new URL(path, "http://localhost")));
}, 60_000);

test.each(["/", "/games", "/game/1-ashfall-keep", "/feel?more=weather.storm", "/for-you"])("%s answers soon that it can't be loaded now, and looks like GoodPlay", async (path) => {
  const start = performance.now();
  const answer = await open(path);
  expect(performance.now() - start).toBeLessThan(4_000);
  expect(answer.status).toBe(503);
  expect(answer.headers.get("retry-after")).toBe("5");
  const html = await answer.text();
  expect(html).toContain('<header class="site-header">');
  expect(html).toContain("Try again</a>");
});

test.each([["/about", 200], ["/no-such-page", 404]])("%s needs no database", async (path, status) => {
  expect((await open(path)).status).toBe(status);
});

test("a monitor hears that something is wrong", async () => {
  expect((await open("/health")).status).toBe(503);
});
