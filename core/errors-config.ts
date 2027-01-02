/**
 * Shared error-reporting configuration, scrubbing, noise filtering, stack parsing
 * and GlitchTip envelope formatting. Used by server, upkeep and browser alike.
 * Zero Node-only imports so the browser stays light.
 */

/** Flip to `true` once https://errors.alperortac.com is open on DNS (no Coolify env var needed). */
export const ERRORS_LIVE = false;

export const ERRORS_ORIGIN = "https://errors.alperortac.com";
/** GoodPlay is project 2; this public ingest key can only send errors. */
export const ERRORS_ENVELOPE = `${ERRORS_ORIGIN}/api/2/envelope/?sentry_key=861ce93175e74143a530b4045b11467d`;

const SECRET_PARAMS = /^(?:code|state|token|password|share|email|key|secret|sentry_key|openid\..*)$/i;
const EXTENSION_RE = /(?:chrome|moz|safari|safari-web)-extension:\/\/|webkit-masked-url:\/\//i;

export interface StackFrame {
  filename: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app: boolean;
}

export interface Breadcrumb {
  timestamp: number;
  category: string;
  message: string;
}

export interface ErrorEventPayload {
  event_id: string;
  timestamp: number;
  platform: "node" | "javascript";
  release?: string;
  transaction?: string;
  fingerprint?: string[];
  user?: { id: string };
  tags: Record<string, string>;
  request?: { url: string; method?: string; headers?: Record<string, string> };
  breadcrumbs?: { values: Breadcrumb[] };
  debug_meta?: { images: { type: "sourcemap"; code_file: string; debug_id: string }[] };
  exception: {
    values: [{ type: string; value: string; stacktrace?: { frames: StackFrame[] } }];
  };
}

/** Removes private list tokens, sign-in links, OAuth codes and secret params while keeping search words. */
export function scrubUrl(raw: string, allowPublicList = false): string {
  try {
    const url = new URL(raw, "https://goodplay.gg");
    const prefix = /^\/+de(?=\/|$)/i.test(url.pathname) ? "/de" : "";
    if (/^\/+(?:de\/+)?shared-list\/+[^/]/i.test(url.pathname) && !allowPublicList) url.pathname = `${prefix}/shared-list`;
    else if (/^\/+(?:de\/+)?share\/+list(?:\/|$)/i.test(url.pathname)) url.pathname = `${prefix}/share/list`;
    else if (/^\/+(?:de\/+)?sign-in\/+callback(?:\/|$)/i.test(url.pathname)) url.pathname = `${prefix}/sign-in/callback`;
    for (const name of [...url.searchParams.keys()]) {
      if (SECRET_PARAMS.test(name)) url.searchParams.delete(name);
    }
    if (/^\/+(?:de\/+)?sign-in\/+mail(?:\/|$)/i.test(url.pathname)) url.hash = "";
    return url.origin === "https://goodplay.gg" && !/^https?:\/\//i.test(raw)
      ? `${url.pathname}${url.search}`
      : `${url.origin}${url.pathname}${url.search}`;
  } catch {
    return scrubText(raw.split("#")[0] ?? "");
  }
}

/** Redacts passwords, tokens, cookies, emails and private list slugs from free-form text. */
export function scrubText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [Filtered]")
    .replace(/((?:password|passwd|token|secret|cookie|authorization|sentry_key|session_token)\s*[=:]\s*)[^\s&;,"']+/gi, "$1[Filtered]")
    .replace(/goodplay\.session_token=[^\s;]+/gi, "goodplay.session_token=[Filtered]")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[Filtered]")
    .replace(/(\/(?:de\/)?(?:shared-list|share\/list)\/)[^\s?#/"']+/gi, "$1[Filtered]");
}

/** Filters aborted requests, browser extension crashes, and self-errors from the error server. */
export function isNoiseError(error: unknown, stack = ""): boolean {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error ?? "");
  const code = error && typeof error === "object" ? String((error as { code?: unknown }).code ?? "") : "";
  if (name === "AbortError" || code === "ABORT_ERR" || code === "ERR_CANCELED") return true;
  if (/aborted|ResizeObserver loop/i.test(message)) return true;
  if (message === "Script error." && !stack) return true;
  const combined = `${message}\n${stack}`;
  if (EXTENSION_RE.test(combined)) return true;
  if (combined.includes("errors.alperortac.com")) return true;
  return false;
}

/** Parses JS/Node stack traces into GlitchTip frames: oldest call first, error place last. */
export function parseStack(stack = ""): StackFrame[] {
  const frames: StackFrame[] = [];
  for (const line of stack.split("\n")) {
    const v8 = /^\s*at (?:async )?(?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line);
    if (v8) {
      const filename = scrubUrl(v8[2]!);
      frames.push({
        filename,
        ...(v8[1] ? { function: v8[1].trim() } : {}),
        lineno: Number(v8[3]),
        colno: Number(v8[4]),
        in_app: !/node_modules|^node:/.test(filename),
      });
      continue;
    }
    const ff = /^([^@]*)@(.+?):(\d+):(\d+)$/.exec(line.trim());
    if (ff) {
      const filename = scrubUrl(ff[2]!);
      frames.push({
        filename,
        ...(ff[1] ? { function: ff[1].trim() } : {}),
        lineno: Number(ff[3]),
        colno: Number(ff[4]),
        in_app: !/node_modules|^node:/.test(filename),
      });
    }
  }
  return frames.reverse();
}

/** Normalizes numbers and IDs out of an error message so identical errors group together. */
export function groupKey(part: string, type: string, message: string, transaction = ""): string {
  const normalized = message
    .replace(/\b[0-9a-f]{8,}\b/gi, "<id>")
    .replace(/\b\d+\b/g, "<n>")
    .slice(0, 120);
  return `${part}|${type}|${normalized}|${transaction}`;
}

/** Formats the 3-line GlitchTip / Sentry envelope. */
export function buildEnvelope(payload: ErrorEventPayload): string {
  return `${JSON.stringify({ event_id: payload.event_id })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(payload)}`;
}

/** Parses `Retry-After` header into milliseconds (clamped between 5s and 10m). */
export function retryAfterMs(header: string | null): number {
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(Math.max(seconds * 1000, 5_000), 600_000);
  return 60_000;
}
