import { type Land, landCalled } from "./words.ts";

/** Groups that are called otherwise now, or were split or merged: where most of their words are. Their addresses stand in links and in search engines, so none ever leaves this list. */
const MOVED: Record<string, string> = {
  "about": "big-themes",
  "action-games": "shooters",
  "building-games": "business",
  "choices": "choices-and-endings",
  "commanding": "strategy",
  "company": "with-others",
  "ending": "choices-and-endings",
  "events": "secrets-and-lies",
  "fear": "horror",
  "fears": "be-warned",
  "getting-stronger": "role-playing",
  "growth": "city-and-empire",
  "in-charge-of": "business",
  "know-how": "thinking",
  "made-of": "look",
  "making": "home-and-farm",
  "music": "music-styles",
  "open-worlds": "exploring",
  "party-and-horror": "horror",
  "places": "in-town",
  "rounds": "arcade",
  "sound": "how-it-sounds",
  "story-games": "how-it-is-told",
  "telling": "how-it-is-told",
  "things": "all-about",
  "thinking-games": "strategy",
  "times": "past-and-future",
  "tonight": "how-long",
  "weather": "nature",
  "worlds": "kinds-of-world",
  "you-are": "who-you-are",
  "your-own-way": "thinking",
};

/** The group that took over from one that isn't there any more. */
export const landMoved = (slug: string): Land | undefined => (Object.hasOwn(MOVED, slug) ? landCalled(MOVED[slug]!) : undefined);
/** The group of an address, a new one or an old one. */
export const landOnceCalled = (slug: string): Land | undefined => landCalled(slug) ?? landMoved(slug);
/** All old addresses, for the test. */
export const OLD_GROUPS = Object.keys(MOVED);
