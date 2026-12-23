import type { IncomingMessage } from "node:http";
import { expect, test } from "vitest";
import { whoAsks } from "../app/account/visitor.ts";

const from = (headers: Record<string, string>, remoteAddress = "127.0.0.1") => ({ headers, socket: { remoteAddress } }) as unknown as IncomingMessage;
const PROXY = "X-Forwarded-For";

test("without a proxy nobody is believed", () => {
  expect(whoAsks(from({ "x-forwarded-for": "192.0.2.1", "cf-connecting-ip": "192.0.2.1" }, "198.51.100.7"), null)).toBe("198.51.100.7");
});

test("behind a proxy only what it has added itself counts", () => {
  expect(whoAsks(from({ "x-forwarded-for": "192.0.2.1, 198.51.100.7" }), PROXY)).toBe("198.51.100.7");
  expect(whoAsks(from({}), PROXY), "Whoever is beside the proxy").toBe("127.0.0.1");
});

test("Cloudflare says who asks, and nobody else can say it in its name", () => {
  for (const edge of ["172.70.1.2", "104.27.255.255", "2606:4700::6810:1", "2a06:98c7:1::1"]) {
    expect(whoAsks(from({ "x-forwarded-for": edge, "cf-connecting-ip": "192.0.2.1" }), PROXY), edge).toBe("192.0.2.1");
    expect(whoAsks(from({ "x-forwarded-for": edge }), PROXY), edge).toBe(edge);
  }
  for (const other of ["198.51.100.7", "104.28.0.1", "2001:db8::1", "not an address"]) {
    expect(whoAsks(from({ "x-forwarded-for": `172.70.1.2, ${other}`, "cf-connecting-ip": "192.0.2.1" }), PROXY), other).toBe(other);
  }
});
