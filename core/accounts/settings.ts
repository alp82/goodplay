import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { loadEnv, readSecret } from "../config.ts";

/** The ways in that somebody else vouches for. */
export const OUTSIDE_WAYS = ["google", "steam", "discord"] as const;
export type OutsideWay = (typeof OUTSIDE_WAYS)[number];

/** Where development keeps its secret and its mails. Git ignores the folder. */
const LOCAL = ".accounts";
export const LOCAL_MAILS = `${LOCAL}/mails`;
const SHORTEST_SECRET = 32;

export interface AccountSettings {
  /** The address that people know, such as "https://goodplay.example". Null on this computer, where any local address will do. */
  home: string | null;
  /** Signs the cookies. */
  secret: string;
  google: { clientId: string; clientSecret: string } | null;
  discord: { clientId: string; clientSecret: string } | null;
  /** The mail service, or the folder that mails are written to on this computer. Null when no mail can be sent. */
  mail: { smtp: string; from: string } | { folder: string } | null;
}

/**
 * What is set up. Each way to sign in shows only when it can work, and without
 * a secret on a public address there are no accounts at all. A public address
 * never falls back to something that is made for development.
 */
export function readAccountSettings(env: NodeJS.ProcessEnv = (loadEnv(), process.env)): AccountSettings | null {
  const home = readHome(env.GOODPLAY_URL?.trim());
  const secret = optional("GOODPLAY_SECRET", env) ?? (home === null ? localSecret(`${LOCAL}/secret`) : null);
  if (secret === null) return null;
  if (secret.length < SHORTEST_SECRET) throw new Error(`GOODPLAY_SECRET needs at least ${SHORTEST_SECRET} characters.`);
  const smtp = optional("SMTP_URL", env);
  const from = env.MAIL_FROM?.trim();
  if (smtp && !from) throw new Error("MAIL_FROM is not set. It is the address that mails come from, such as: Goodplay <hello@goodplay.example>");
  return {
    home, secret,
    google: pair("GOOGLE", env),
    discord: pair("DISCORD", env),
    mail: smtp && from ? { smtp, from } : home === null ? { folder: LOCAL_MAILS } : null,
  };
}

function readHome(address: string | undefined): string | null {
  if (!address) return null;
  const { origin, protocol, hostname } = new URL(address);
  if (protocol === "https:") return origin;
  if (isLocal(hostname)) return null;
  throw new Error("GOODPLAY_URL has to start with https:// so that nobody on the way can read along.");
}

export const isLocal = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";

/**
 * The address that this visit runs on, for links in mails and for the way back
 * from Google. The browser's own word counts only on this computer: on a public
 * one it could make a link in a mail lead somewhere else.
 */
export function originFor(settings: AccountSettings, host: string | null): string | null {
  if (settings.home) return settings.home;
  if (!host || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)) return null;
  return `http://${host}`;
}

/** A secret that may be missing. One that is named and can't be read is still an error. */
const optional = (name: string, env: NodeJS.ProcessEnv): string | null => (env[name]?.trim() || env[`${name}_FILE`] ? readSecret(name, env) : null);

function pair(name: "GOOGLE" | "DISCORD", env: NodeJS.ProcessEnv) {
  const [clientId, clientSecret] = [optional(`${name}_CLIENT_ID`, env), optional(`${name}_CLIENT_SECRET`, env)];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** Made once on a computer where somebody develops, so that they stay signed in when the server starts anew. */
function localSecret(path: string): string {
  mkdirSync(dirname(path), { recursive: true });
  try {
    // Two servers that start at once must not end up with two secrets.
    writeFileSync(path, randomBytes(32).toString("base64url"), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  return readFileSync(path, "utf8").trim();
}
