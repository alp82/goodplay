import type { IncomingMessage } from "node:http";
import { expect, test } from "vitest";
import { readInFront, whoAsks } from "../app/account/visitor.ts";

const from = (headers: Record<string, string>, remoteAddress = "127.0.0.1") => ({ headers, socket: { remoteAddress } }) as unknown as IncomingMessage;
const KEY = "a key of our own zone, long enough";
const PROXY = { proxyHeader: "X-Forwarded-For" };
const BOTH = { ...PROXY, cloudflareKey: KEY };
/** One of each kind of address that Cloudflare asks from. */
const EDGES = ["172.70.1.2", "104.27.255.255", "2606:4700::6810:1", "2a06:98c7:1::1"];

test("without a proxy nobody is believed", () => {
  expect(whoAsks(from({ "x-forwarded-for": "192.0.2.1", "cf-connecting-ip": "192.0.2.1" }, "198.51.100.7"), { proxyHeader: null })).toBe("198.51.100.7");
});

test("behind a proxy only what it has added itself counts", () => {
  expect(whoAsks(from({ "x-forwarded-for": "192.0.2.1, 198.51.100.7" }), PROXY)).toBe("198.51.100.7");
  expect(whoAsks(from({}), PROXY), "Whoever is beside the proxy").toBe("127.0.0.1");
});

test("without a key Cloudflare is never believed, because everybody can send requests from there", () => {
  for (const edge of EDGES) expect(whoAsks(from({ "x-forwarded-for": edge, "cf-connecting-ip": "192.0.2.1", "x-goodplay-key": KEY }), PROXY), edge).toBe(edge);
});

test("our own zone at Cloudflare says who asks", () => {
  for (const edge of EDGES) expect(whoAsks(from({ "x-forwarded-for": edge, "cf-connecting-ip": "192.0.2.1", "x-goodplay-key": KEY }), BOTH), edge).toBe("192.0.2.1");
});

test("nobody else can say it in its name", () => {
  for (const key of ["", "wrong", KEY.slice(0, -1), `${KEY}x`]) {
    expect(whoAsks(from({ "x-forwarded-for": EDGES[0]!, "cf-connecting-ip": "192.0.2.1", "x-goodplay-key": key }), BOTH), key).toBe(EDGES[0]);
  }
  expect(whoAsks(from({ "x-forwarded-for": EDGES[0]!, "cf-connecting-ip": "192.0.2.1" }), BOTH), "Another zone or a Worker").toBe(EDGES[0]);
  for (const other of ["198.51.100.7", "104.28.0.1", "2001:db8::1", "not an address"]) {
    expect(whoAsks(from({ "x-forwarded-for": `172.70.1.2, ${other}`, "cf-connecting-ip": "192.0.2.1", "x-goodplay-key": KEY }), BOTH), other).toBe(other);
  }
});

test("a key that somebody could guess stops the site, and none is the start", () => {
  expect(() => readInFront({ GOODPLAY_CLOUDFLARE_KEY: "short" })).toThrow(/^GOODPLAY_CLOUDFLARE_KEY needs at least 32 characters/);
  expect(readInFront({ GOODPLAY_PROXY_HEADER: "X-Forwarded-For", GOODPLAY_CLOUDFLARE_KEY: "" })).toEqual({ proxyHeader: "X-Forwarded-For", cloudflareKey: null });
});
