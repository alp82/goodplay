import { isRouteErrorResponse } from "react-router";
import { buildEnvelope, ERRORS_ENVELOPE, ERRORS_LIVE, groupKey, isNoiseError, parseStack, retryAfterMs, scrubText, scrubUrl, type Breadcrumb, type ErrorEventPayload, type StackFrame } from "../core/errors-config.ts";
import { LANGUAGE } from "../core/language.ts";

declare const GOODPLAY_RELEASE: string;

const MAX_PER_VISIT = 10;
const MAX_BREADCRUMBS = 15;
const TIMEOUT_MS = 2_500;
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

/** The address of the list on the page, if everybody may find it. Just after a link the page before can still be there. */
const publicList = () => document.querySelector("[data-public-list]")?.getAttribute("data-public-list");

/** Where somebody pressed, and never what it says: a sign holds what they think of a game, and a button can hold the name of their list. */
function pressed(element: Element): string {
  if (element instanceof HTMLAnchorElement) return `a: ${/^https?:/.test(element.href) ? scrubUrl(element.href) : "no page"}`;
  const around = element.parentElement?.closest("section, dialog, form, fieldset, header, footer, main");
  return [element, around].map((one) => one && [one.tagName.toLowerCase(), one.classList[0]].filter(Boolean).join(".")).filter(Boolean).join(" in ");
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
  const pageUrl = scrubUrl(location.href, publicList());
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
      })
      .catch(() => {
        // Never let a broken error server affect the visitor.
      });
  } catch {
    // A broken sender cannot cause an error of its own.
  }
}

/** What the page for errors was shown for, with the number that the server wrote on it. */
export function reportPage(error: unknown, number: Element | null): void {
  const rid = /req-[0-9a-f]+/.exec(number?.textContent ?? "")?.[0];
  reportBrowserError(isRouteErrorResponse(error) ? new Error(`The page answers with ${error.status}`) : error, { rid });
}

/** Hooks global JS errors, rejected promises, failed script/link loads, and light breadcrumbs. */
export function startBrowserErrors(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  addCrumb("navigation", scrubUrl(location.href, publicList()));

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
    addCrumb("click", pressed(el));
  }, true);
}

/** Hears of errors from the first page on, and remembers where somebody went. */
export function noteNavigation(path: string): void {
  startBrowserErrors();
  if (typeof window !== "undefined") addCrumb("navigation", scrubUrl(path, publicList()));
}

/** Resets browser error state (for tests). */
export function resetBrowserErrors(): void {
  sentCount = 0;
  blockedUntil = 0;
  seenGroups.clear();
  breadcrumbs.length = 0;
  visitSid = null;
}
