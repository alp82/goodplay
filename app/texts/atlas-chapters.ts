import { both } from "../../core/language.ts";
import type { Place } from "../word-planet/groups.ts";

// The wheel has no destination for some of the most specific details in a
// fingerprint. Give them a home here, keeping the catalogue's translations.
export const chapters: Record<string, [Place, string, string]> = {
  // The demo list has three groups and no place on the planet.
  creatures: ["world", "Creatures", both("Creatures", "Wesen")],
  weather: ["world", "Nature", both("Weather", "Wetter")],
  house: ["building", "Home and farm", both("House", "Haus")],
  "story.drives": ["story", "Adventures", both("What drives the story", "Was die Geschichte antreibt")],
  "story.bonds": ["story", "People", both("Relationships", "Beziehungen")],
  "lead.who.object": ["action", "Controls", both("What you control", "Was du steuerst")],
  "theme.subjects": ["story", "Big themes", both("Subjects", "Themen")],
  "sound.speech": ["mood", "How it sounds", both("Voices", "Stimmen")],
  "fight.flow": ["action", "Fighting", both("In a fight", "Im Kampf")],
  "controls.ways_to_play": ["action", "Controls", both("Ways to play", "Bedienung")],
  "challenge.difficulty_options": ["action", "Challenge", both("Difficulty settings", "Schwierigkeitsgrade")],
  "challenge.failure_costs": ["action", "Challenge", both("After a defeat", "Nach einer Niederlage")],
  "shape.again": ["action", "Arcade", both("Reasons to return", "Gründe zum Weiterspielen")],
  "shape.sitting": ["good", "How long", both("One sitting", "Am Stück")],
  "shape.saving": ["good", "Time and money", both("Saving", "Speichern")],
  "shape.length": ["good", "How long", both("To finish", "Bis zum Ende")],
  "together.group": ["good", "Good for", both("Players", "Spielerzahl")],
  "asks.language": ["good", "Good for", both("Language", "Sprache")],
  "asks.works_without": ["good", "Good for", both("Playable without", "Auch möglich")],
  "look.technique": ["world", "Look", both("Art", "Grafik")],
  "look.figures": ["world", "Look", both("Characters", "Figuren")],
  "kind.names.paddle_game": ["action", "Arcade", both("Arcade", "Arcade")],
};
export const clock = both(["under 5 min", "5–15 min", "15–30 min", "30–60 min", "1–2 hours", "over 2 hours"], ["unter 5 Min.", "5–15 Min.", "15–30 Min.", "30–60 Min.", "1–2 Std.", "über 2 Std."]);
export const people = both("People", "Menschen");
export const suspend = both("suspend and resume", "unterbrechen und fortsetzen");
