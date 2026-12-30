import { accountDetails } from "./details.ts";
import { connectedNumber, disconnectSteam } from "./imported.ts";
import { createHash, randomBytes } from "node:crypto";
import { generateGenericState, isAPIError, parseGenericState } from "better-auth/api";
import { deleteSessionCookie, setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import type { Database } from "../db/client.ts";
import { type Auth, BASE_PATH, FAILED_PATH, type Inside, isStandIn, LONGEST_PASSWORD, makeAuth, SHORTEST_PASSWORD, standIn, type Visit, visit, type Visitor } from "./auth.ts";
import { AppAccess } from "./oauth.ts";
import { joinAccounts } from "./join.ts";
import { inCommon } from "../in-common.ts";
import { type Language, LANGUAGE, languageOf, ROOT } from "../language.ts";
import { addressLetter, changedLetter, connectedLetter, linkLetter, passwordLetter } from "./letters.ts";
import { type Limit, Limits } from "./limits.ts";
import type { Post } from "./mail.ts";
import type { AccountSettings } from "./settings.ts";
import { FRESH_FOR, readSteamAnswer, steamAddress } from "./steam.ts";
import { tidy } from "./tidy.ts";
import { OUTSIDE_WAYS, type OutsideWay } from "./ways.ts";

/** Whoever asks: their cookies, and the network they come from. */
export interface Caller {
  headers: Headers;
  network: string;
}

export interface Somebody {
  id: string;
  /** Null for somebody who came with Steam and hasn't added one. */
  email: string | null;
}

/** The cookies that go with an answer. */
interface WithCookies {
  headers: Headers;
}
interface TooOften {
  is: "wait";
  /** Seconds until the next try. */
  wait: number;
  /** It isn't their doing: everybody together has asked for as many mails as may go out. */
  isFull?: boolean;
}
type SignedIn = WithCookies & { is: "in"; to: string };

/** What a link from a mail leads to. */
export type Opened =
  | SignedIn
  | TooOften
  /** It was opened in another browser than the one that asked, or a password is still missing. */
  | { is: "ask"; what: "enter" | "password"; email: string }
  /** An address is added only where somebody is signed in. */
  | { is: "elsewhere" }
  /** The address belongs to an account that this one can't be joined with. */
  | { is: "taken" }
  /** Used, too old, or never there. */
  | { is: "gone" };

export type Returned = WithCookies & { to: string; problem: "failed" | "taken" | null };

/** What a link from a mail stands for. The database has it under a hash of the link's token. */
interface Proof {
  is: "mail";
  what: "enter" | "password" | "address";
  email: string;
  /** The hash of the password that was chosen with the address. It counts only in the browser where that happened. */
  password: string | null;
  /** A hash of what the browser that asked has in its cookie. */
  browser: string;
  /** Whose account the address is for. */
  account: string | null;
  to: string;
}

const [MINUTE, LINK_WORKS_FOR] = [60, 30 * 60];
const hashOf = (text: string) => createHash("sha256").update(text).digest("base64url");
const makeToken = () => randomBytes(32).toString("base64url");
const TOKEN = /^[\w-]{43}$/;

/** Everything about signing in, for one address of the site. */
export class Accounts {
  readonly origin: string;
  readonly settings: AccountSettings;
  readonly #sql: Database;
  readonly #auth: Auth;
  readonly #limits: Limits;
  readonly apps: AppAccess;
  get limits() { return this.#limits; }
  readonly #post: Post | null;

  constructor(sql: Database, settings: AccountSettings, origin: string, post: Post | null) {
    [this.#sql, this.settings, this.origin, this.#post] = [sql, settings, origin, post];
    this.#auth = makeAuth(sql, settings, origin);
    this.#limits = new Limits(sql, settings.secret);
    this.apps = new AppAccess(sql, origin, settings.secret);
  }

  /** What there is to sign in with. The others don't show. */
  get ways(): { outside: OutsideWay[]; mail: boolean } {
    return { outside: OUTSIDE_WAYS.filter((way) => way === "steam" || this.settings[way] !== null), mail: this.#post !== null };
  }

  /** Who is signed in. The cookies that come back keep somebody signed in who is here often. */
  async who({ headers }: Pick<Caller, "headers">, { renew = false } = {}): Promise<{ somebody: Somebody | null; session: string | null } & WithCookies> {
    const { response, headers: answer } = await this.#auth.api.getSession({ headers, query: { disableRefresh: !renew }, returnHeaders: true });
    return { somebody: response && somebodyOf(response.user), session: response && response.session.id, headers: cookiesOf(answer) };
  }

  // Google, Steam and Discord

  /** Where to send somebody who wants to sign in this way, or to add it to the account that they are in. */
  async leaveFor(way: OutsideWay, caller: Caller, { to, connect }: { to: string; connect: boolean }): Promise<(WithCookies & { is: "leave"; address: string }) | TooOften> {
    const wait = await this.#limits.take("ways from", caller.network);
    if (wait) return { is: "wait", wait };
    // They come back to the one address that Google and Discord know, whatever language they left from. So these have it in them.
    const [back, goesTo] = [ROOT + (connect ? "/account" : signInPath(to)), ROOT + to];
    if (way === "steam") {
      return this.#inside(caller.headers, async (ctx) => {
        const me = connect ? await this.#sessionOf(caller.headers) : null;
        const { state } = await generateGenericState(ctx, {
          callbackURL: goesTo, errorURL: back, codeVerifier: "", expiresAt: Date.now() + 10 * MINUTE * 1000,
          ...(me && { link: { userId: me.id, email: me.email ?? "" } }),
        });
        return { is: "leave", address: steamAddress(this.#steamReturn(state)) };
      });
    }
    const wish = { headers: caller.headers, body: { provider: way, callbackURL: goesTo, errorCallbackURL: `${FAILED_PATH}?${new URLSearchParams({ back })}` }, returnHeaders: true } as const;
    const { response, headers } = connect ? await this.#auth.api.linkSocialAccount(wish) : await this.#auth.api.signInSocial(wish);
    if (!response.url) throw new Error("The library knows no way there.");
    return { is: "leave", address: response.url, headers: cookiesOf(headers) };
  }

  /** Somebody comes back from there. */
  async comeBack(way: OutsideWay, search: URLSearchParams, caller: Caller): Promise<Returned> {
    if (!this.ways.outside.includes(way) || (await this.#limits.take("ways from", caller.network))) return { to: BASE_PATH, problem: "failed", headers: new Headers() };
    void tidy(this.#sql);
    if (way === "steam") return this.#comeBackFromSteam(search, caller);
    const now: Visit = { visitor: null, isConnected: false, isFirst: false };
    const me = await this.#sessionOf(caller.headers);
    const request = new Request(new URL(`${BASE_PATH}/callback/${way}?${search}`, this.origin), { headers: caller.headers });
    const response = await visit.run(now, () => this.#auth.handler(request));
    const [headers, location] = [cookiesOf(response.headers), response.headers.get("location")];
    if (!location) return { to: BASE_PATH, problem: "failed", headers };
    const { pathname, search: said, searchParams } = new URL(location, this.origin);
    // Any other address is the page that they wanted to go to. An "error" in that one says nothing.
    if (pathname !== FAILED_PATH) return this.#connected(me, now, { to: `${pathname}${said}`, problem: null, headers }, caller);
    const [error, back] = [searchParams.get("error"), searchParams.get("back") ?? BASE_PATH];
    if (error === "access_denied") return { to: back, problem: null, headers };
    const { visitor } = now;
    if (error !== "account_already_linked_to_different_user" || !visitor) return { to: back, problem: "failed", headers };
    // They have just shown that the other account is theirs as well.
    return this.#inside(caller.headers, async (ctx) => ({ to: back, problem: me && (await this.#becomeOne(ctx, me, visitor, back)) ? null : "taken" }), headers);
  }

  /**
   * Google or Discord opens an account from now on that was there before,
   * because its owner has connected it, or came back with the address that the
   * account has. When an account without an address is signed in here, it gets
   * the one that is confirmed there.
   */
  async #connected(me: Somebody | null, { visitor, isConnected, isFirst }: Visit, answer: Returned, caller: Caller): Promise<Returned> {
    if (!visitor || !isConnected || isFirst) return answer;
    return this.#inside(caller.headers, async (ctx) => {
      const owner = await this.#ownerOf(ctx, visitor);
      if (owner) this.#tellAbout(visitor.way, owner, answer.to);
      if (me && owner?.id === me.id && me.email === null && visitor.email) await this.#addAddress(ctx, me, visitor.email);
      return { to: answer.to, problem: answer.problem };
    }, answer.headers);
  }

  /** Nobody can add a way into somebody's account without their knowing. `to` is where they go on, and says in which language they are here. */
  #tellAbout(way: string, { email }: Somebody, to: string): void {
    const letter = connectedLetters.get(languageOf(to)) ?? connectedLetter;
    if (email) this.#post?.add(async () => letter(email, way, this.origin));
  }

  async #comeBackFromSteam(search: URLSearchParams, caller: Caller): Promise<Returned> {
    return this.#inside(caller.headers, async (ctx): Promise<Omit<Returned, "headers">> => {
      const state = search.get("state") ?? "";
      // It belongs to this browser, and to one visit. Without it anybody could sign somebody in to an account of their own.
      const known = await parseGenericState(ctx, state).catch(() => null);
      if (!known) return { to: BASE_PATH, problem: "failed" };
      const back = known.errorURL ?? BASE_PATH;
      if (search.get("openid.mode") === "cancel") return { to: back, problem: null };
      const answer = await readSteamAnswer(search, this.#steamReturn(state)).catch(() => null);
      const { internalAdapter } = ctx.context;
      const isNew = answer && (await internalAdapter.reserveVerificationValue({ identifier: `steam:${answer.nonce}`, value: "", expiresAt: new Date(Date.now() + 2 * FRESH_FOR) }));
      if (!answer || !isNew) return { to: back, problem: "failed" };
      const visitor: Visitor = { way: "steam", theirId: answer.steamId, email: null };
      const owner = await this.#ownerOf(ctx, visitor);
      if (known.link) {
        const me = await this.#sessionOf(caller.headers);
        if (me?.id !== known.link.userId) return { to: back, problem: "failed" };
        if (owner && owner.id !== me.id) return { to: back, problem: (await this.#becomeOne(ctx, me, visitor, back)) ? null : "taken" };
        if (!owner) {
          await internalAdapter.linkAccount({ userId: me.id, providerId: "steam", accountId: answer.steamId });
          this.#tellAbout("steam", me, back);
        }
        return { to: known.callbackURL, problem: null };
      }
      await this.#signIn(ctx, owner?.id ?? (await this.#newAccount(ctx, standIn(), visitor)), "steam");
      return { to: known.callbackURL, problem: null };
    });
  }

  #steamReturn = (state: string) => `${this.origin}${BASE_PATH}/callback/steam?state=${state}`;

  async #ownerOf(ctx: Inside, { way, theirId }: Visitor): Promise<Somebody | null> {
    const owner = await ctx.context.internalAdapter.findAccountOwnerByKey({ providerId: way, accountId: theirId });
    return owner?.kind === "owned" ? somebodyOf(owner.user) : null;
  }

  /** Joins the account that somebody is in with the one that they have just signed in to. */
  async #becomeOne(ctx: Inside, me: Somebody, visitor: Visitor, to: string): Promise<boolean> {
    const owner = await this.#ownerOf(ctx, visitor);
    const stays = owner && (await joinAccounts(this.#sql, me.id, owner.id));
    if (!stays) return false;
    if (stays !== me.id) await this.#signIn(ctx, stays, visitor.way);
    this.#tellAbout(visitor.way, me, to);
    return true;
  }

  // An address, with a password or with a link

  /** Signs in with a password. An address without an account, or without a password, takes just as long and gets the same answer. */
  async enterWithPassword(caller: Caller, { email, password, to }: { email: string; password: string; to: string }): Promise<SignedIn | TooOften | { is: "no" }> {
    const address = readAddress(email);
    const wait = await this.#limits.takeAll(["passwords from", caller.network], ["password for", address ?? ""]);
    if (wait) return { is: "wait", wait };
    if (!address) return { is: "no" };
    try {
      const { headers } = await this.#auth.api.signInEmail({ headers: caller.headers, body: { email: address, password }, returnHeaders: true });
      return { is: "in", to, headers: cookiesOf(headers) };
    } catch (error) {
      if (isAPIError(error)) return { is: "no" };
      throw error;
    }
  }

  /**
   * Sends a link to an address. The answer is the same whether the address has
   * an account or not. Only the mail differs, and it is written afterwards.
   */
  async askForLink(caller: Caller, wish: { what: "enter" | "password"; email: string; password?: string; to: string } | { what: "address"; email: string; account: string; to: string }): Promise<(WithCookies & { is: "sent" }) | TooOften | { is: "no" }> {
    const [email, post] = [readAddress(wish.email), this.#post];
    if (!email || !post) return { is: "no" };
    const wait = await this.#limits.takeAll(["mails from", caller.network], ["mail to", email]);
    if (wait) return { is: "wait", wait };
    // Last, or somebody who has asked too often would use up what is there for everybody.
    const full = await this.#limits.take("mails of all", "");
    if (full) return { is: "wait", wait: full, isFull: true };
    void tidy(this.#sql);
    return this.#inside(caller.headers, async (ctx) => {
      const { what, to } = wish;
      const password = wish.what === "enter" && wish.password ? await ctx.context.password.hash(wish.password) : null;
      const [token, browser] = [makeToken(), (await browserOf(ctx)) ?? makeToken()];
      const proof: Proof = { is: "mail", what, email, password, browser: hashOf(browser), account: wish.what === "address" ? wish.account : null, to };
      await ctx.context.internalAdapter.createVerificationValue({ identifier: identifierOf(token), value: JSON.stringify(proof), expiresAt: new Date(Date.now() + LINK_WORKS_FOR * 1000) });
      const cookie = ctx.context.createAuthCookie("asked", { maxAge: LINK_WORKS_FOR });
      await ctx.setSignedCookie(cookie.name, browser, ctx.context.secret, cookie.attributes);
      // After the "#", so that it is sent to no server, stands in no log and is used up by no program that only looks at links.
      const link = `${this.origin}${ROOT}${BASE_PATH}/mail#${token}`;
      post.add(async () => {
        if (what === "address") return addressLetter(email, link);
        const known = await this.#waysOf(email);
        return what === "password" ? passwordLetter(email, link, { isKnown: known !== null }) : linkLetter(email, link, { ways: known, withPassword: password !== null });
      });
      return { is: "sent" };
    });
  }

  /**
   * Somebody has opened a link from a mail. In the browser that asked for it
   * they are in at once. Anywhere else they have to press a button first,
   * because mail programs open links too. And a password that was chosen with
   * the address counts only in that first browser: whoever has the mail decides
   * about the password, and never somebody who only typed in the address.
   */
  async open(caller: Caller, { token, sure, password }: { token: string; sure: boolean; password?: string }): Promise<Opened> {
    const wait = await this.#limits.take("links from", caller.network);
    if (wait) return { is: "wait", wait };
    if (!TOKEN.test(token)) return { is: "gone" };
    return this.#inside(caller.headers, async (ctx): Promise<Omit<SignedIn, "headers"> | Exclude<Opened, SignedIn>> => {
      const { internalAdapter } = ctx.context;
      const found = readProof(await internalAdapter.findVerificationValue(identifierOf(token)));
      if (!found) return { is: "gone" };
      const asked = await browserOf(ctx);
      const isSame = asked !== null && hashOf(asked) === found.browser;
      const typed = password !== undefined && isPassword(password) ? password : null;
      const needsPassword = found.what === "password" || (found.password !== null && !isSame);
      const me = found.what === "address" ? await this.#sessionOf(caller.headers) : null;
      if (found.what === "address") {
        if (me?.id !== found.account) return { is: "elsewhere" };
      } else if (needsPassword) {
        if (!typed) return { is: "ask", what: "password", email: found.email };
      } else if (!isSame && !sure) return { is: "ask", what: "enter", email: found.email };

      // From here on it is used up. Of two that come at once, one gets it.
      const proof = readProof(await internalAdapter.consumeVerificationValue(identifierOf(token)));
      if (!proof) return { is: "gone" };
      if (me) return (await this.#addAddress(ctx, me, proof.email)) ? { is: "in", to: proof.to } : { is: "taken" };
      await this.#enter(ctx, proof, needsPassword ? typed : null);
      return { is: "in", to: proof.to };
    }) as Promise<Opened>;
  }

  /** Signs in whoever has the mail. The password that they have typed just now counts more than the one that the mail was asked for with. */
  async #enter(ctx: Inside, { email, password }: Proof, typed: string | null): Promise<void> {
    const id = (await ctx.context.internalAdapter.findUserByEmail(email))?.user.id ?? (await this.#newAccount(ctx, email));
    const hash = typed ? await ctx.context.password.hash(typed) : password;
    if (hash) await this.#setPassword(ctx, id, email, hash);
    await this.#signIn(ctx, id, "mail");
  }

  /** A new account, or the one that they have just got in another tab: with the same address, or from the same visitor. */
  async #newAccount(ctx: Inside, email: string, visitor?: Visitor): Promise<string> {
    const { internalAdapter } = ctx.context;
    const somebody = { email, emailVerified: true, name: "" };
    try {
      if (!visitor) return (await internalAdapter.createUser(somebody, { method: "magic-link" })).id;
      // The account and the way into it are there together, or neither of them is.
      return (await internalAdapter.createOAuthUser(somebody, { providerId: visitor.way, accountId: visitor.theirId })).user.id;
    } catch (error) {
      const other = visitor ? await this.#ownerOf(ctx, visitor) : (await internalAdapter.findUserByEmail(email))?.user;
      if (!other) throw error;
      return other.id;
    }
  }

  async #signIn(ctx: Inside, id: string, way: string): Promise<void> {
    const user = await ctx.context.internalAdapter.findUserById(id);
    if (!user) throw new Error("The account is gone.");
    await setSessionCookie(ctx, { user, session: await ctx.context.internalAdapter.createSession(id, false, { way }) });
  }

  /** Whoever knew the old password, or had a session, is out. */
  async #setPassword({ context: { internalAdapter } }: Inside, id: string, email: string, hash: string): Promise<void> {
    const before = await internalAdapter.findCredentialAccount(id);
    if (before) await internalAdapter.updatePassword(id, hash);
    else await internalAdapter.linkAccount({ userId: id, providerId: "credential", accountId: id, password: hash });
    await internalAdapter.deleteUserSessions(id);
    await this.#sql`delete from account_grants where account_id = ${id}`;
    if (before) this.#post?.add(async () => changedLetter(email, this.origin));
  }

  async #addAddress(ctx: Inside, me: Somebody, email: string): Promise<boolean> {
    const other = await ctx.context.internalAdapter.findUserByEmail(email);
    if (other?.user.id === me.id) return true;
    if (me.email) return false;
    if (!other) return (await ctx.context.internalAdapter.updateUser(me.id, { email, emailVerified: true })) !== null;
    const stays = await joinAccounts(this.#sql, me.id, other.user.id);
    if (stays && stays !== me.id) await this.#signIn(ctx, stays, "mail");
    return stays !== null;
  }

  // The account

  details = (person: Somebody) => accountDetails(this.#sql, person);

  /** Takes a way away, but never the last one. Other browsers that came in that way are signed out. */
  async disconnect({ id, email }: Somebody, way: OutsideWay | "credential", { headers }: Pick<Caller, "headers">): Promise<boolean> {
    const here = await this.#auth.api.getSession({ headers, query: { disableRefresh: true } });
    return this.#sql.begin(async (tx) => {
      const ways = await tx<{ way: string }[]>`select way from account_ways where account_id = ${id} for update`;
      const hasMail = email !== null && this.#post !== null;
      if (!hasMail && !ways.some((other) => other.way !== way && other.way !== "credential")) return false;
      const removed = await tx`delete from account_ways where account_id = ${id} and way = ${way}`;
      if (way === "steam" && removed.count) await disconnectSteam(tx, id);
      await tx`delete from account_sessions where account_id = ${id} and way = ${way} and id <> ${here?.session.id ?? ""}`;
      await tx`delete from account_grants where account_id = ${id}`;
      return true;
    });
  }

  async signOut({ headers }: Pick<Caller, "headers">): Promise<WithCookies> {
    const answer = await this.#auth.api.signOut({ headers, returnHeaders: true });
    return { headers: cookiesOf(answer.headers) };
  }

  async signOutElsewhere({ headers }: Pick<Caller, "headers">): Promise<void> {
    const me = await this.#sessionOf(headers);
    await this.#auth.api.revokeOtherSessions({ headers });
    if (me) await this.#sql`delete from account_grants where account_id = ${me.id}`;
  }

  /** Everything about somebody, at once: the account, their list, all sessions, and links that are still on their way. */
  async remove({ id, email }: Somebody, { headers }: Pick<Caller, "headers">): Promise<WithCookies> {
    await this.#sql.begin(async (tx) => {
      await tx`delete from accounts where id = ${id}`;
      await tx`delete from account_proofs where position(${id} in value) > 0 ${email ? tx`or position(${JSON.stringify(email)} in value) > 0` : tx``}`;
      const personal: Limit[] = ["apps for", "calls for", "searches for", "writes for", "undos for", "list of"];
      await tx`delete from account_tries where key in ${tx(personal.map((limit) => this.#limits.key(limit, id)))}`;
      if (email) await tx`delete from account_tries where key in ${tx((["mail to", "password for"] as Limit[]).map((limit) => this.#limits.key(limit, email)))}`;
    });
    return this.#inside(headers, async (ctx) => (deleteSessionCookie(ctx), {}));
  }

  /** A look only. Even an expired session must not cause a cleanup or refresh here. */
  async connectedSteam(headers: Headers): Promise<string | null> {
    const { steam } = await this.#inside(headers, async (ctx) => {
      const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
      return { steam: token ? await connectedNumber(this.#sql, token) : null };
    });
    return steam;
  }

  /** Counts a look at somebody's list. */
  takeList = (id: string) => this.#limits.take("list of", id);
  takeCollections = (account:string, network:string) => this.#limits.takeAll(["collections from", network], ["list of", account]);

  /** The ways besides a password that an address signs in with, or null when it has no account. */
  async #waysOf(email: string): Promise<string[] | null> {
    const [row] = await this.#sql<{ ways: string[] }[]>`
      select coalesce((select array_agg(way order by created_at) from account_ways w where w.account_id = a.id and way <> 'credential'), '{}') as ways from accounts a where email = ${email}`;
    return row?.ways ?? null;
  }

  #sessionOf = async (headers: Headers) => (await this.who({ headers })).somebody;

  /** Work with the library's own means. What it says about cookies comes back with the answer. */
  async #inside<T extends object>(headers: Headers, work: (ctx: Inside) => Promise<T>, before = new Headers()): Promise<T & WithCookies> {
    const answer = await this.#auth.api.inside({ headers, body: { work }, returnHeaders: true });
    for (const cookie of cookiesOf(answer.headers).getSetCookie()) before.append("set-cookie", cookie);
    return { ...(answer.response as T), headers: before };
  }
}

const somebodyOf = ({ id, email }: { id: string; email: string }): Somebody => ({ id, email: isStandIn(email) ? null : email });
const identifierOf = (token: string) => `mail:${token}`;
/** Everybody comes back from Google, Steam and Discord to the English site, and the mail about it is in the language that they left from. */
const connectedLetters = inCommon("letters about a new way in", () => new Map<Language, typeof connectedLetter>());
connectedLetters.set(LANGUAGE, connectedLetter);

const signInPath = (to: string) => `${BASE_PATH}${to === "/" ? "" : `?${new URLSearchParams({ to })}`}`;
export const isPassword = (text: string) => text.length >= SHORTEST_PASSWORD && text.length <= LONGEST_PASSWORD;

/** An address as we keep it, or null when it can't be one that gets mail. */
export function readAddress(text: string): string | null {
  const address = z.email().max(254).safeParse(text.trim().toLowerCase());
  return address.success && !isStandIn(address.data) ? address.data : null;
}

function readProof(row: { value: string; expiresAt: Date } | null): Proof | null {
  if (!row || row.expiresAt <= new Date()) return null;
  const proof = JSON.parse(row.value) as Proof;
  return proof.is === "mail" ? proof : null;
}

/** What we gave this browser when it asked for a link. Anything that we didn't sign counts as nothing. */
async function browserOf(ctx: Inside): Promise<string | null> {
  const asked = await ctx.getSignedCookie(ctx.context.createAuthCookie("asked").name, ctx.context.secret);
  return asked && TOKEN.test(asked) ? asked : null;
}

/** Only the cookies, because everything else in the library's answer is for its own addresses. */
function cookiesOf(from: Headers): Headers {
  const headers = new Headers();
  for (const cookie of from.getSetCookie()) headers.append("set-cookie", cookie);
  return headers;
}
