import { randomBytes } from "node:crypto";
import { buildEnvelope, ERRORS_ENVELOPE, ERRORS_LIVE, groupKey, isNoiseError, parseStack, retryAfterMs, scrubText, scrubUrl, type ErrorEventPayload } from "./errors-config.ts";
import { inCommon } from "./in-common.ts";
import { currentRequestId } from "./request-id.ts";

/** GlitchTip allows 120 errors per minute from one server IP; enforce the same cap locally. */
const MAX_PER_MINUTE = 120;
const WINDOW_MS = 60_000;
const GROUP_WINDOW_MS = 60_000;
const TIMEOUT_MS = 2_500;

interface SenderState {
  sent: number[];
  groups: Map<string, number>;
  blockedUntil: number;
}

const state = inCommon<SenderState>("glitchtip sender", () => ({ sent: [], groups: new Map(), blockedUntil: 0 }));

export interface ServerErrorContext {
  part: "site" | "upkeep";
  language?: string;
  rid?: string;
  sid?: string;
  code?: string;
  job?: string;
  userId?: string;
  request?: { url: string; method?: string; userAgent?: string | null };
}

/** Where errors go, or null. Only a container on the server knows its commit, so no test and nobody's own computer sends any. */
export function errorsEndpoint(): string | null {
  const override = process.env.GOODPLAY_ERRORS_URL?.trim();
  if (override) return override;
  return ERRORS_LIVE && process.env.SOURCE_COMMIT ? ERRORS_ENVELOPE : null;
}

export function errorsEnabled(): boolean {
  return errorsEndpoint() !== null;
}

/** Resets rate limits and grouping state (for tests). */
export function resetErrorSender(): void {
  state.sent.length = 0;
  state.groups.clear();
  state.blockedUntil = 0;
}

function canSend(group: string, now: number): boolean {
  if (now < state.blockedUntil) return false;
  while (state.sent.length > 0 && now - state.sent[0]! >= WINDOW_MS) state.sent.shift();
  if (state.sent.length >= MAX_PER_MINUTE) return false;
  const last = state.groups.get(group);
  if (last !== undefined && now - last < GROUP_WINDOW_MS) return false;
  if (state.groups.size > 500) {
    for (const [key, at] of state.groups) if (now - at >= GROUP_WINDOW_MS) state.groups.delete(key);
  }
  state.sent.push(now);
  state.groups.set(group, now);
  return true;
}

function errorCodeOf(error: unknown, explicit?: string): string | undefined {
  if (explicit) return explicit.slice(0, 64);
  if (error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code.slice(0, 64);
  }
  return undefined;
}

function buildTags(context: ServerErrorContext, error: unknown): Record<string, string> {
  const tags: Record<string, string> = { part: context.part };
  const rid = context.rid ?? currentRequestId();
  const code = errorCodeOf(error, context.code);
  if (context.language) tags.language = context.language;
  if (rid) tags.rid = rid;
  if (context.sid) tags.sid = context.sid;
  if (code) tags.code = code;
  if (context.job) tags.job = context.job;
  return tags;
}

function buildRequest(context: ServerErrorContext, url: string | undefined): ErrorEventPayload["request"] {
  if (!url) return undefined;
  const req: NonNullable<ErrorEventPayload["request"]> = { url };
  if (context.request?.method) req.method = context.request.method;
  if (context.request?.userAgent) req.headers = { "User-Agent": context.request.userAgent.slice(0, 300) };
  return req;
}

function buildPayload(error: unknown, context: ServerErrorContext, now: number): { group: string; payload: ErrorEventPayload } {
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  const type = error instanceof Error ? error.name || "Error" : "Error";
  const value = scrubText(error instanceof Error ? error.message : String(error ?? "unknown error")).slice(0, 1000);
  const url = context.request ? scrubUrl(context.request.url) : undefined;
  const transaction = url ? url.replace(/^https?:\/\/[^/]+/, "").split("?")[0] : context.job ? `upkeep:${context.job}` : undefined;
  const group = groupKey(context.part, type, value, transaction);
  const frames = parseStack(stack);
  const release = process.env.SOURCE_COMMIT?.slice(0, 7) || undefined;
  const userId = context.userId && context.userId.length <= 128 && !/[@\s]/.test(context.userId) ? context.userId : undefined;
  const payload: ErrorEventPayload = {
    event_id: randomBytes(16).toString("hex"),
    timestamp: Math.floor(now / 1000),
    platform: "node",
    ...(release ? { release } : {}),
    ...(transaction ? { transaction } : {}),
    fingerprint: [group],
    ...(userId ? { user: { id: userId } } : {}),
    tags: buildTags(context, error),
    ...(url ? { request: buildRequest(context, url) } : {}),
    exception: { values: [{ type, value, ...(frames.length > 0 ? { stacktrace: { frames } } : {}) }] },
  };
  return { group, payload };
}

/**
 * Fire-and-forget error report to GlitchTip from the site server or upkeep.
 * Never awaits on the caller's critical path, never throws, and respects rate limits and 429 backoff.
 */
export function reportServerError(error: unknown, context: ServerErrorContext): void {
  try {
    const endpoint = errorsEndpoint();
    if (!endpoint || Date.now() < state.blockedUntil) return;
    const stack = error instanceof Error ? (error.stack ?? "") : "";
    if (isNoiseError(error, stack)) return;

    const now = Date.now();
    const { group, payload } = buildPayload(error, context, now);
    if (!canSend(group, now)) return;

    void fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope" },
      body: buildEnvelope(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
      .then((response) => {
        // Unread, an answer keeps its connection and its memory.
        void response.body?.cancel().catch(() => {});
        if (response.status === 429) state.blockedUntil = Math.max(state.blockedUntil, Date.now() + retryAfterMs(response.headers.get("retry-after")));
      })
      .catch(() => {
        // A broken error server or network must never affect GoodPlay.
      });
  } catch {
    // A broken error sender must never cause an error of its own.
  }
}
