import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { BlockList, isIPv6 } from "node:net";

/**
 * The networks that Cloudflare asks from, as https://www.cloudflare.com/ips
 * names them. Looked at on 23 December 2026. The list changes every few years,
 * and a network that is missing here only makes its visitors share one limit.
 */
const CLOUDFLARE = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
  "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32",
];
const kindOf = (address: string) => (isIPv6(address) ? "ipv6" : "ipv4");
const cloudflare = new BlockList();
for (const network of CLOUDFLARE) {
  const [address, bits] = network.split("/") as [string, string];
  cloudflare.addSubnet(address, Number(bits), kindOf(address));
}

/** Our own zone at Cloudflare adds this header with a key that only it and the server know. */
const KEY_HEADER = "x-goodplay-key";
const SHORTEST_KEY = 32;

export interface InFront {
  /** The header to which our own proxy adds who asks. */
  proxyHeader: string | null;
  /** The key of our zone at Cloudflare. Without one, Cloudflare isn't believed. */
  cloudflareKey?: string | null;
}

/** What the settings say about who stands in front of the site. */
export function readInFront(env: NodeJS.ProcessEnv): InFront {
  const cloudflareKey = env.GOODPLAY_CLOUDFLARE_KEY?.trim() || null;
  if (cloudflareKey && cloudflareKey.length < SHORTEST_KEY) throw new Error(`GOODPLAY_CLOUDFLARE_KEY needs at least ${SHORTEST_KEY} characters. Make one with: openssl rand -hex 32`);
  return { proxyHeader: env.GOODPLAY_PROXY_HEADER?.trim() || null, cloudflareKey };
}

/** As long for a key that is nearly right as for any other. */
const isSame = (said: string, key: string) => timingSafeEqual(createHash("sha256").update(said).digest(), createHash("sha256").update(key).digest());

/**
 * The address that a request comes from. Our own proxy writes it at the end of
 * `proxyHeader`, and whatever stood there before is only claimed. Cloudflare
 * can stand in front of that, and then says itself who asks. It is believed
 * only with the key of our own zone, because everybody can send requests from
 * Cloudflare's networks, with any header that they like.
 */
export function whoAsks(request: IncomingMessage, { proxyHeader, cloudflareKey = null }: InFront): string {
  const said = proxyHeader ? request.headers[proxyHeader.toLowerCase()] : null;
  if (typeof said !== "string") return request.socket.remoteAddress ?? "";
  const nearest = said.split(",").at(-1)!.trim();
  const [behind, key] = [request.headers["cf-connecting-ip"], request.headers[KEY_HEADER]];
  if (!cloudflareKey || typeof behind !== "string" || typeof key !== "string") return nearest;
  return isSame(key, cloudflareKey) && cloudflare.check(nearest, kindOf(nearest)) ? behind.trim() : nearest;
}
