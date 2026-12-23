import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import type { GenericEndpointContext } from "@better-auth/core";
import { betterAuth } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { PostgresJSDialect } from "kysely-postgres-js";
import * as z from "zod";
import type { Database } from "../db/client.ts";
import type { AccountSettings } from "./settings.ts";

const DAY = 86_400;
/** Somebody who comes back at least once in this time stays signed in. */
const SIGNED_IN_FOR = 90 * DAY;
export const [SHORTEST_PASSWORD, LONGEST_PASSWORD] = [10, 128];

/** All addresses of the library begin with this, such as the way back from Google. */
export const BASE_PATH = "/sign-in";

/**
 * Every account needs an address for the library, and Steam gives none. A
 * stand-in can never get a mail and is never shown. It is random, so it can't
 * be guessed and nobody can ask for a link to it.
 */
const STAND_IN = "@no-address.invalid";
export const standIn = () => `${randomUUID()}${STAND_IN}`;
export const isStandIn = (email: string) => email.endsWith(".invalid");

/** Somebody whom Google or Discord has just vouched for, kept until their visit is answered. */
export interface Visitor {
  way: string;
  theirId: string;
  /** Only one that is confirmed there. */
  email: string | null;
}
/** `isNew` says that this visit has added a way to an account. */
export const visit = new AsyncLocalStorage<{ visitor: Visitor | null; isNew: boolean }>();

/**
 * What the library gets to know about somebody from Google or Discord: the
 * number, and the address only when it is confirmed there. An address that
 * isn't must not open or join any account, so it counts as none.
 */
const only = (way: string, theirId: string, email: string | null | undefined, isConfirmed: unknown) => {
  const now = visit.getStore();
  const confirmed = email && isConfirmed === true && !isStandIn(email.toLowerCase()) ? email.toLowerCase() : null;
  if (now) now.visitor = { way, theirId, email: confirmed };
  return { name: "", image: undefined, email: confirmed ?? standIn(), emailVerified: true };
};

/** The library's own context: the cookies to set, the database and the secret. */
export type Inside = GenericEndpointContext;

/** Runs work of ours with the same means that the library's own endpoints have. No address leads here. */
const inside = createAuthEndpoint(
  "/inside",
  { method: "POST", requireHeaders: true, body: z.custom<{ work: (ctx: Inside) => Promise<unknown> }>(), metadata: { SERVER_ONLY: true } },
  (ctx) => ctx.body.work(ctx as unknown as Inside),
);

/**
 * better-auth for one address of the site. It keeps the sessions and their
 * cookies, hashes passwords, and goes to Google and Discord and back. Only that
 * way back has an address of its own, see `accounts.ts`. Everything else is
 * called from there, after its own checks.
 */
export function makeAuth(sql: Database, settings: AccountSettings, origin: string) {
  const isSecure = origin.startsWith("https://");
  return betterAuth({
    baseURL: origin,
    basePath: BASE_PATH,
    trustedOrigins: [origin],
    secret: settings.secret,
    database: { dialect: new PostgresJSDialect({ postgres: sql }), type: "postgres", transaction: true },
    plugins: [{ id: "goodplay", endpoints: { inside } }],
    user: { modelName: "accounts", fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" } },
    session: {
      modelName: "account_sessions",
      fields: { userId: "account_id", expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
      expiresIn: SIGNED_IN_FOR,
      updateAge: DAY,
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "account_ways",
      fields: { userId: "account_id", providerId: "way", accountId: "their_id", createdAt: "created_at", updatedAt: "updated_at" },
      updateAccountOnSignIn: false,
      accountLinking: {
        enabled: true,
        // Nobody is trusted by name: without a confirmed address there is no joining.
        trustedProviders: [],
        requireLocalEmailVerified: true,
        // Somebody who is signed in may add a Discord account that has another address.
        allowDifferentEmails: true,
        updateUserInfoOnLink: false,
      },
    },
    verification: {
      modelName: "account_proofs",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
      storeIdentifier: "hashed",
    },
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: SHORTEST_PASSWORD, maxPasswordLength: LONGEST_PASSWORD },
    socialProviders: {
      ...(settings.google && {
        google: { ...settings.google, disableDefaultScope: true, scope: ["openid", "email"], prompt: "select_account" as const, mapProfileToUser: ({ sub, email, email_verified }) => only("google", sub, email, email_verified) },
      }),
      ...(settings.discord && {
        discord: { ...settings.discord, disableDefaultScope: true, scope: ["identify", "email"], mapProfileToUser: ({ id, email, verified }) => only("discord", id, email, verified) },
      }),
    },
    // The table has no room for anything else that a provider or a browser tells about somebody.
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, name: undefined, image: undefined } }) } },
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: undefined, userAgent: undefined } }) } },
      account: {
        create: {
          before: async (way) => ({ data: { ...way, ...NO_TOKENS } }),
          after: async () => {
            const now = visit.getStore();
            if (now) now.isNew = true;
          },
        },
        update: { before: async (way) => ({ data: { ...way, ...NO_TOKENS } }) },
      },
    },
    advanced: {
      cookiePrefix: "goodplay",
      useSecureCookies: isSecure,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: isSecure, path: "/" },
      // As long as the library waits for somebody to come back from Google. A second factor takes its time.
      cookies: { state: { attributes: { maxAge: 600 } } },
      ipAddress: { disableIpTracking: true },
      database: { validateSchema: false },
    },
    onAPIError: { errorURL: `${origin}${BASE_PATH}` },
    // `limits.ts` counts, because this one doesn't know about addresses.
    rateLimit: { enabled: false },
    // Its messages can hold an address or a token.
    logger: { disabled: true },
    telemetry: { enabled: false },
  });
}

const NO_TOKENS = { accessToken: undefined, refreshToken: undefined, idToken: undefined, accessTokenExpiresAt: undefined, refreshTokenExpiresAt: undefined, scope: undefined };

export type Auth = ReturnType<typeof makeAuth>;
