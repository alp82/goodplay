/**
 * One list of all GoodPlay Rybbit events and one tiny fire-and-forget helper.
 * Each event names which of the three product questions it answers.
 * Nothing here ever waits for Rybbit or throws when Rybbit is blocked, slow or down.
 */

import { LANGUAGE } from "../core/language.ts";

/** Single source of truth for event names and which question each answers. */
export const EVENTS = {
  game_opened: "where people leave, which features they use",
  rating_saved: "which features they use",
  for_you_opened: "which features they use, where people leave",
  list_created: "which features they use",
  list_published: "which features they use",
  atlas_opened: "which features they use",
  video_played: "which features they use",
  shop_link_pressed: "which features they use",
  search_used: "which features they use",
  search_zero_results: "what they search for without success",
  search_result_opened: "where people leave, which features they use",
  language_switched: "which features they use",
  signed_in: "who returns, which features they use",
} as const satisfies Record<string, string>;

export interface EventProps {
  game_opened: { from: string; game_id: number };
  /** Never which one: what somebody thinks of a game stays in their account, and the event names its page. */
  rating_saved: { kind: "opinion" | "state" };
  for_you_opened: { view: "start" | "games" | "want" | "rated" };
  list_created: { source: string };
  list_published: { games: number };
  atlas_opened: { from: string };
  video_played: { kind: string };
  shop_link_pressed: { shop: string };
  search_used: { place: "header" | "games" | "charts"; query: string; results: number };
  search_zero_results: { text: string; place: "header" | "games" | "charts" | "feel" | "lists"; language: string };
  search_result_opened: { via: "dropdown" | "enter" | "list"; game_id: number };
  language_switched: { from: string; to: string };
  signed_in: { way: string };
}

export type EventName = keyof typeof EVENTS & keyof EventProps;

interface RybbitWindow extends Window {
  rybbit?: {
    event?: (name: string, properties?: Record<string, string | number | boolean>) => void;
    identify?: (userId: string) => void;
    clearUserId?: () => void;
  };
  goodplayAccount?: string;
}

let shown: string | null = null;

/** Sends one typed event to Rybbit. Fire-and-forget; never waits, never throws. What comes before its script goes as soon as that is there, and nowhere when it is blocked. */
export function noteEvent<K extends EventName>(name: K, properties: EventProps[K]): void {
  if (typeof window === "undefined") return;
  try {
    const send = () => (window as RybbitWindow).rybbit?.event?.(name, properties as Record<string, string | number | boolean>);
    if ((window as RybbitWindow).rybbit) send();
    else document.querySelector("script[data-site-id]")?.addEventListener("load", send, { once: true });
  } catch {
    // Blocked, slow or broken analytics must never affect the page.
  }
}

let searched = "";
let missed = "";

/** One search counts once, however often its page comes back or is filtered. */
export function noteSearch(place: EventProps["search_used"]["place"], query: string, results: number): void {
  if (query !== searched) noteEvent("search_used", { place, query, results });
  searched = query;
  noteNothing(place, query, results);
}

/** Words or filters that lead to no game. Once, even if the header and then the page say so. Only for an answer that came: a failed one says nothing about the games. */
export function noteNothing(place: EventProps["search_zero_results"]["place"], text: string, results: number): void {
  if (results > 0 || !text || text === missed) return;
  missed = text;
  noteEvent("search_zero_results", { text, place, language: LANGUAGE });
}

/** Attaches the opaque account number while signed in, and clears it on sign-out. Never sends name or email. */
export function noteAccount(id: string | null): void {
  if (typeof window === "undefined") return;
  const next = id && id.length <= 128 && !/[@\s]/.test(id) ? id : null;
  const w = window as RybbitWindow;
  w.goodplayAccount = next ?? undefined;
  if (next === shown) return;
  shown = next;
  try {
    if (next) w.rybbit?.identify?.(next);
    else w.rybbit?.clearUserId?.();
  } catch {
    // Ignore when Rybbit is unavailable.
  }
}

const SOURCES: Record<string, string> = {
  "": "home",
  games: "games",
  "top-games": "top_games",
  feel: "feel",
  "for-you": "for_you",
  lists: "lists",
  "shared-list": "shared_list",
  game: "game",
  "which-game": "which_game",
};

/** Turns a GoodPlay path and query string into a short source label for `game_opened`. */
export function sourceOf(pathname: string, search = ""): string {
  const first = pathname.replace(/^\/de(?=\/|$)/, "").split("/")[1] ?? "";
  if (/^(?:games|top-games)$/.test(first) && /[?&]q=[^&]/.test(search)) return "search";
  return SOURCES[first] ?? "other";
}
