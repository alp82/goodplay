/**
 * What it takes to have two pages at once: which of them stays, the frame for the one that isn't the document, and the
 * flight between both. No page waits for it, so it comes once the browser has time.
 */
export { Moving } from "./moving.ts";
export { goTo, turnTo } from "./pile.ts";
