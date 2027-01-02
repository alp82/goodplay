/**
 * Shared error-reporting configuration, scrubbing, noise filtering, stack parsing
 * and GlitchTip envelope formatting. Used by server, upkeep and browser alike.
 * Zero Node-only imports so the browser stays light.
 */

export { ERRORS_LIVE } from "./errors-live.ts";

export const ERRORS_ORIGIN = "https://errors.alperortac.com";
/** GoodPlay is project 2; this public ingest key can only send errors. */
export const ERRORS_ENVELOPE = `${ERRORS_ORIGIN}/api/2/envelope/?sentry_key=861ce93175e74143a530b4045b11467d`;

const SECRET_PARAMS = /^(?:code|state|share|(?:.*[_-])?(?:key|token|secret|password)|e?mail|openid\..*)$/i;
/** What follows these opens a private list or an account. */
const PRIVATE = /^\/+(de\/+)?(shared-list|share\/+list|sign-in\/+(?:callback|mail))(?:\/|$)/i;
/** As long as the address of a list. */
const LONG_NUMBER = /\b[0-9a-f]{40,}\b/gi;
const FILTERED = "[Filtered]";
/** So much of a message is looked at, and so much of a stack. Both can hold what somebody sent. */
const [LONGEST_TEXT, LONGEST_STACK, LONGEST_LINE, MOST_FRAMES] = [4_000, 20_000, 500, 50];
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

/** An address without what opens a private list or an account. Search words stay. `publicList` is the address of the list on the page, if everybody may find it. */
export function scrubUrl(raw: string, publicList?: string | null): string {
  try {
    const url = new URL(raw, "https://goodplay.gg");
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      // No page of ours has such an address.
    }
    const [, german, part] = PRIVATE.exec(path) ?? [];
    if (part && !(publicList && path.split("/").includes(publicList))) {
      url.pathname = `${german ? "/de" : ""}/${part.toLowerCase().replace(/\/+/g, "/")}`;
      url.search = "";
    }
    for (const [name, value] of [...url.searchParams]) {
      if (SECRET_PARAMS.test(name) || /\S@\S/.test(value)) url.searchParams.delete(name);
      // Where somebody goes after signing in is an address too.
      else if (/^(?:\/|https?:)/i.test(value)) url.searchParams.set(name, scrubUrl(value));
    }
    const rest = publicList ? url.pathname + url.search : (url.pathname + url.search).replace(LONG_NUMBER, FILTERED);
    return /^https?:\/\//i.test(raw) ? url.origin + rest : rest;
  } catch {
    return FILTERED;
  }
}

/** A text without passwords, keys, cookies, mail addresses and what opens a private list or an account. */
export function scrubText(input: string): string {
  return input
    .slice(0, LONGEST_TEXT)
    .replace(/\bhttps?:\/\/[^\s"'<>]+/gi, (address) => scrubUrl(address))
    .replace(/(:\/\/)[^\s/@"']{1,300}@/g, `$1${FILTERED}@`)
    .replace(/(\/(?:shared-list|share\/list|sign-in\/(?:mail|callback)))[/?#][^\s"']*/gi, "$1")
    .replace(/((?:authorization|cookie)["']?\s*[=:]\s*)[^\n]+/gi, `$1${FILTERED}`)
    .replace(/Bearer\s+[\w.~+/=-]+/gi, `Bearer ${FILTERED}`)
    .replace(/((?:password|passwd|token|secret|key)["']?\s*[=:]\s*["']?)[^\s&;,"']+/gi, `$1${FILTERED}`)
    .replace(/[\w.%+-]{1,64}@[a-z0-9.-]{1,255}\.[a-z]{2,}/gi, FILTERED)
    .replace(LONG_NUMBER, FILTERED);
}

/** Filters aborted requests, browser extension crashes, and self-errors from the error server. */
export function isNoiseError(error: unknown, stack = ""): boolean {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error ?? "");
  const code = error && typeof error === "object" ? String((error as { code?: unknown }).code ?? "") : "";
  if (name === "AbortError" || code === "ABORT_ERR" || code === "ERR_CANCELED") return true;
  // A time-out says "aborted" as well, and is one to hear of.
  if (/^ResizeObserver loop|^The render was aborted/i.test(message)) return true;
  if (message === "Script error." && !stack) return true;
  const combined = `${message}\n${stack}`;
  if (EXTENSION_RE.test(combined)) return true;
  if (combined.includes("errors.alperortac.com")) return true;
  return false;
}

/** In a browser a script can stand in the page itself, and then the address of the page is its file. */
const fileOf = (place: string): string => (/^https?:/i.test(place) ? scrubUrl(place) : place.replace(/^file:\/\//, ""));

/** Parses JS/Node stack traces into GlitchTip frames: oldest call first, error place last. */
export function parseStack(stack = ""): StackFrame[] {
  const frames: StackFrame[] = [];
  for (const line of stack.slice(0, LONGEST_STACK).split("\n")) {
    if (frames.length >= MOST_FRAMES) break;
    if (line.length > LONGEST_LINE) continue;
    const v8 = /^\s*at (?:async )?(?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line);
    if (v8) {
      const filename = fileOf(v8[2]!);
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
      const filename = fileOf(ff[2]!);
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
