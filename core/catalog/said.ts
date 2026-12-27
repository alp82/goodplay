import { both, LANGUAGE } from "../language.ts";

/**
 * IGDB's own names for what a game is, in the language of the site. It has them
 * in English only. One that isn't here yet stays as IGDB calls it.
 */
const SAID: Partial<Record<string, Record<string, string>>> = both({}, {
  genre: {
    Arcade: "Arcade", "Card & Board Game": "Karten- und Brettspiel", Fighting: "Kampfspiel", "Hack and slash/Beat 'em up": "Hack and Slash, Beat ’em up", Music: "Musik",
    Pinball: "Flipper", Platform: "Jump ’n’ Run", "Point-and-click": "Point-and-Click", Puzzle: "Rätsel", "Quiz/Trivia": "Quiz", Racing: "Rennspiel",
    "Real Time Strategy (RTS)": "Echtzeitstrategie", "Role-playing (RPG)": "Rollenspiel", Simulator: "Simulation", Strategy: "Strategie", Tactical: "Taktik", "Turn-based strategy (TBS)": "Rundenstrategie",
  },
  theme: {
    "4X (explore, expand, exploit, and exterminate)": "4X", Business: "Wirtschaft", Comedy: "Comedy", Educational: "Lernspiel", Erotic: "Erotik", Historical: "Geschichte", Kids: "Für Kinder",
    "Non-fiction": "Wahre Begebenheiten", "Open world": "Open World", Romance: "Romantik", "Science fiction": "Science-Fiction", Mystery: "Mystery", Warfare: "Krieg",
  },
  perspective: { Auditory: "Nur zum Hören", "Bird view / Isometric": "Von oben, isometrisch", "First person": "Ego-Perspektive", "Side view": "Von der Seite", Text: "Text", "Third person": "Third Person", "Virtual Reality": "Virtual Reality" },
  type: {
    "Expanded Game": "Erweiterte Fassung", Expansion: "Erweiterung", "Pack / Addon": "Add-on", Port: "Portierung", Season: "Season", "Standalone Expansion": "Eigenständige Erweiterung", "Main Game": "Hauptspiel",
  },
  status: { Cancelled: "eingestellt", Delisted: "nicht mehr erhältlich", "Early Access": "Early Access", Offline: "Server abgeschaltet", Released: "erschienen", Rumored: "nur ein Gerücht" },
  release: { "Advanced Access": "Vorabzugang", Cancelled: "eingestellt", "Digital Compatibility Release": "digital, abwärtskompatibel", "Next-Gen Optimization Patch Release": "Next-Gen-Update", Offline: "Server abgeschaltet" },
  region: { asia: "Asien", australia: "Australien", brazil: "Brasilien", china: "China", europe: "Europa", japan: "Japan", korea: "Korea", new_zealand: "Neuseeland", north_america: "Nordamerika", worldwide: "weltweit" },
  language: {
    Arabic: "Arabisch", "Chinese (Simplified)": "Chinesisch (vereinfacht)", "Chinese (Traditional)": "Chinesisch (traditionell)", Czech: "Tschechisch", Danish: "Dänisch", Dutch: "Niederländisch", English: "Englisch",
    "English (UK)": "Englisch (UK)", Finnish: "Finnisch", French: "Französisch", German: "Deutsch", Hebrew: "Hebräisch", Hungarian: "Ungarisch", Italian: "Italienisch", Japanese: "Japanisch", Korean: "Koreanisch",
    Norwegian: "Norwegisch", Polish: "Polnisch", "Portuguese (Brazil)": "Portugiesisch (Brasilien)", "Portuguese (Portugal)": "Portugiesisch (Portugal)", Russian: "Russisch", "Spanish (Mexico)": "Spanisch (Mexiko)",
    "Spanish (Spain)": "Spanisch (Spanien)", Swedish: "Schwedisch", Thai: "Thailändisch", Turkish: "Türkisch", Ukrainian: "Ukrainisch", Vietnamese: "Vietnamesisch",
  },
  link: { "Official Website": "Offizielle Website", "Community Wiki": "Community-Wiki", "Humble Store": "Humble Store" },
});

export type SaidKind = "genre" | "theme" | "perspective" | "type" | "status" | "release" | "region" | "language" | "link";

export const said = (kind: SaidKind, name: string): string => SAID[kind]?.[name] ?? name;

/** The same for a list from the database, which it had in order by the English names. */
export const allSaid = <One extends { name: string }>(kind: SaidKind, list: readonly One[]): One[] =>
  (LANGUAGE === "en" ? [...list] : list.map((one) => ({ ...one, name: said(kind, one.name) })).sort((a, b) => a.name.localeCompare(b.name, LANGUAGE)));
