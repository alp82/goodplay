import { both } from "../../core/language.ts";

/** What runs on somebody's computer. */
export const kinds = both(["Old laptop", "Everyday computer", "Gaming PC", "Strong gaming PC", "My computer"], ["Alter Laptop", "Normaler PC", "Gaming-PC", "Starker Gaming-PC", "Mein Computer"]);
export const computer = both("Computer", "Computer");
export const change = both((name: string) => `Change computer, ${name}`, (name) => `Computer ändern, ${name}`);
export const yours = both("Your computer", "Dein Computer");
export const onYours = both("On your computer · ", "Auf deinem Computer · ");
export const fields = both(["Graphics card", "Processor", "Memory"], ["Grafikkarte", "Prozessor", "Arbeitsspeicher"]);
export const noMatch = both("No match", "Nichts gefunden");
export const forget = both("Forget computer", "Computer vergessen");
export const done = both("Done", "Fertig");
export const hints = both({ well: "Should run well", enough: "Just about", short: "Probably too demanding" }, { well: "Läuft wohl gut", enough: "Läuft gerade so", short: "Wohl zu anspruchsvoll" });
export const yoursFirst = both("Games for your computer first", "Spiele für deinen Computer zuerst");
export const finding = both("Finding games…", "Suche Spiele …");
export const builtIn = both((maker: string) => `${maker} built-in`, (maker) => `${maker} integriert`);
