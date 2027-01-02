import { buildEnvelope, ERRORS_ENVELOPE, ERRORS_LIVE, groupKey, isNoiseError, parseStack, retryAfterMs, scrubText, scrubUrl, type Breadcrumb, type ErrorEventPayload, type StackFrame } from "../core/errors-config.ts";
import { LANGUAGE } from "../core/language.ts";

declare const GOODPLAY_RELEASE: string;

const MAX_PER_VISIT = 10;
const MAX_BREADCRUMBS = 15;
const TIMEOUT_MS = 2_500;
const NEVER_RETRY = new Set([400, 403, 413]);
const DEBUG_IDS_KEY = "_sentryDebugIds";

interface ErrorWindow extends Window {
  goodplayAccount?: string;
  goodplayErrorsUrl?: string;
}

let installed = false;
let sentCount = 0;
let blockedUntil = 0;
const seenGroups = new Set<string>();
const breadcrumbs: Breadcrumb[] = [];
let visitSid: string | null = null;

function sid(): string {
  if (!visitSid) {
    visitSid = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replaceAll("-", "").slice(0, 12)
      : Math.random().toString(16).slice(2, 14);
  }
  return visitSid;
}

function eventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().replaceAll("-", "");
  return (Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2) + "0".repeat(32)).slice(0, 32);
}

function endpoint(): string | null {
  if (typeof window === "undefined") return null;
  const w = window as ErrorWindow;
  if (w.goodplayErrorsUrl) return w.goodplayErrorsUrl;
  return ERRORS_LIVE && location.origin === "https://goodplay.gg" ? ERRORS_ENVELOPE : null;
}

function addCrumb(category: string, message: string): void {
  breadcrumbs.push({ timestamp: Math.floor(Date.now() / 1000), category, message: scrubText(message).slice(0, 200) });
  if (breadcrumbs.length > MAX_BREADCRUMBS) breadcrumbs.shift();
}

function debugMetaFor(frames: StackFrame[]): ErrorEventPayload["debug_meta"] | undefined {
  const map = Reflect.get(globalThis, DEBUG_IDS_KEY) as Record<string, string> | undefined;
  if (!map || frames.length === 0) return undefined;
  const images: { type: "sourcemap"; code_file: string; debug_id: string }[] = [];
  const seen = new Set<string>();
  for (const [stack, debugId] of Object.entries(map)) {
    const file = parseStack(stack).at(-1)?.filename;
    if (file && !seen.has(file)) {
      seen.add(file);
      images.push({ type: "sourcemap", code_file: file, debug_id: debugId });
    }
  }
  return images.length > 0 ? { images } : undefined;
}

function browserAccount(): string | undefined {
  const id = (window as ErrorWindow).goodplayAccount;
  return id && !/[@\s]/.test(id) ? id : undefined;
}

function browserRelease(): string | undefined {
  return typeof GOODPLAY_RELEASE === "string" && GOODPLAY_RELEASE ? GOODPLAY_RELEASE : undefined;
}

function buildBrowserPayload(error: unknown, now: number, extra?: { rid?: string; kind?: string }): { group: string; payload: ErrorEventPayload } {
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  const type = error instanceof Error ? error.name || "Error" : extra?.kind || "Error";
  const value = scrubText(error instanceof Error ? error.message : String(error ?? "unknown error")).slice(0, 1000);
  const publicList = typeof document !== "undefined" && document.querySelector("[data-public-list]") !== null;
  const pageUrl = scrubUrl(location.href, publicList);
  const transaction = new URL(pageUrl, location.origin).pathname;
  const group = groupKey("site", type, value, transaction);
  const frames = parseStack(stack);
  const account = browserAccount();
  const release = browserRelease();
  const meta = debugMetaFor(frames);
  const payload: ErrorEventPayload = {
    event_id: eventId(),
    timestamp: Math.floor(now / 1000),
    platform: "javascript",
    ...(release ? { release } : {}),
    transaction,
    fingerprint: [group],
    ...(account ? { user: { id: account } } : {}),
    tags: { part: "site", language: LANGUAGE, sid: sid(), ...(extra?.rid ? { rid: extra.rid } : {}) },
    request: { url: pageUrl },
    ...(breadcrumbs.length > 0 ? { breadcrumbs: { values: breadcrumbs.slice() } } : {}),
    ...(meta ? { debug_meta: meta } : {}),
    exception: { values: [{ type, value, ...(frames.length > 0 ? { stacktrace: { frames } } : {}) }] },
  };
  return { group, payload };
}

/** Sends one browser error to GlitchTip. Deduplicated per visit, fire-and-forget, never throws. */
export function reportBrowserError(error: unknown, extra?: { rid?: string; kind?: string }): void {
  try {
    const url = endpoint();
    if (!url) return;
    const now = Date.now();
    if (now < blockedUntil || sentCount >= MAX_PER_VISIT) return;
    const stack = error instanceof Error ? (error.stack ?? "") : "";
    if (isNoiseError(error, stack)) return;

    const { group, payload } = buildBrowserPayload(error, now, extra);
    if (seenGroups.has(group)) return;
    seenGroups.add(group);
    sentCount += 1;

    void fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope" },
      body: buildEnvelope(payload),
      cache: "no-store",
      keepalive: true,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
      .then((response) => {
        if (response.status === 429) blockedUntil = Math.max(blockedUntil, Date.now() + retryAfterMs(response.headers.get("retry-after")));
        else if (NEVER_RETRY.has(response.status)) return;
      })
      .catch(() => {
        // Never let a broken error server affect the visitor.
      });
  } catch {
    // A broken sender cannot cause an error of its own.
  }
}

/** Hooks global JS errors, rejected promises, failed script/link loads, and light breadcrumbs. */
export function startBrowserErrors(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  addCrumb("navigation", scrubUrl(location.href, document.querySelector("[data-public-list]") !== null));

  window.addEventListener("error", (event) => {
    if (event.error) return reportBrowserError(event.error);
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "SCRIPT" || target.tagName === "LINK")) {
      const src = (target as HTMLScriptElement).src || (target as HTMLLinkElement).href || "";
      if (src.includes("a.alperortac.com") || src.includes("errors.alperortac.com")) return;
      reportBrowserError(new Error(`Failed to load ${target.tagName.toLowerCase()}: ${scrubUrl(src)}`), { kind: "ResourceLoadError" });
    }
  }, true);

  window.addEventListener("unhandledrejection", (event) => {
    reportBrowserError(event.reason instanceof Error ? event.reason : new Error(String(event.reason ?? "Unhandled promise rejection")));
  });

  document.addEventListener("click", (event) => {
    const el = (event.target as HTMLElement | null)?.closest("a, button");
    if (!el) return;
    const label = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 60);
    if (label) addCrumb("click", `${el.tagName.toLowerCase()}: ${label}`);
  }, true);
}

/** Records a navigation step for breadcrumbs. */
export function noteNavigation(path: string): void {
  if (typeof window !== "undefined") addCrumb("navigation", scrubUrl(path, document.querySelector("[data-public-list]") !== null));
}

/** Resets browser error state (for tests). */
export function resetBrowserErrors(): void {
  sentCount = 0;
  blockedUntil = 0;
  seenGroups.clear();
  breadcrumbs.length = 0;
  visitSid = null;
}
