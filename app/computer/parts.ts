import { findPart, graphicsCards, processors, presets, type Computer, type Part } from "../../core/computer/index.ts";

export const memory = [2, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128].map((n) => n + " GB");
export const fields = ["Graphics card", "Processor", "Memory"];
/** Stands behind the presets, and is for whoever has other parts. */
export const MINE = presets.length;
/** What a choice is called, wherever it is named. */
export const kinds = [...presets.map(({ name }) => name), "My computer"];
/** `own` are the parts of "My computer", which a preset doesn't make anybody lose. */
export interface Choice { kind: number; parts: string[]; computer: Computer; own?: string[] | undefined }

export function preset(kind: number): Choice {
  const { graphics, processor, computer } = presets[kind]!;
  return { kind, parts: [graphics.name, processor.name, computer.memory + " GB"], computer };
}
const kindOf = (parts: string[]) => {
  const kind = presets.findIndex((_, at) => preset(at).parts.join() === parts.join());
  return kind < 0 ? MINE : kind;
};

function readParts(parts: unknown): Pick<Choice, "parts" | "computer"> | null {
  if (!Array.isArray(parts) || parts.length !== fields.length || !parts.every((part) => typeof part === "string")) return null;
  const graphics = findPart(graphicsCards, parts[0]!);
  const processor = findPart(processors, parts[1]!);
  if (!graphics || !processor || !memory.includes(parts[2]!)) return null;
  return { parts: [graphics.name, processor.name, parts[2]!], computer: { graphics: graphics.step, processor: processor.step, memory: parseInt(parts[2]!, 10) } };
}

/** Re-read the names when the scale changes. Never trust a stored step. Browsers have stored own parts under the preset that they began with. */
export function readChoice(value: unknown): Choice | null {
  const { kind: stored, parts, own } = (value ?? {}) as Choice;
  const read = readParts(parts);
  if (!read || !Number.isInteger(stored) || !kinds[stored]) return null;
  const kind = stored === MINE ? MINE : kindOf(read.parts);
  return { kind, ...read, own: kind === MINE ? read.parts : readParts(own)?.parts };
}

/** What a press on a row chooses. "My computer" without parts of its own begins with those that stand there. */
export function press(kind: number, pc: Choice | null, stored: unknown): Choice {
  const own = readParts(stored);
  if (kind !== MINE) return { ...preset(kind), own: own?.parts };
  const { parts, computer } = own ?? pc ?? preset(1);
  return { kind, parts, computer, own: parts };
}

export function withPart(pc: Choice, field: number, name: string): Choice | null {
  const parts = pc.parts.with(field, name);
  return readChoice({ kind: kindOf(parts), parts, own: pc.own });
}

export function family(name: string): string {
  const card = name.match(/GeForce (RTX|GTX) (\d{2})\d{2}/);
  if (card) return "GeForce " + card[1] + " " + card[2];
  const older = name.match(/GeForce GTX (\d)\d{2}/);
  if (older) return "GeForce GTX " + older[1] + "00";
  const series = name.match(/GeForce (GT|MX)|Radeon (HD|R[579]|RX Vega)|AMD (FX|Athlon|Phenom)/);
  if (series) return series[0];
  if (name.includes("GeForce")) return "GeForce";
  const rx = name.match(/Radeon RX (\d)(\d{2,3})/);
  if (rx) return "Radeon RX " + rx[1] + "0".repeat(rx[2]!.length);
  if (name.includes("Radeon")) return "AMD built-in";
  // First generation has three digits. Mobile parts like 1135G7 have four.
  const intel = name.match(/Core i\d-(\d+)/)?.[1];
  if (intel) return "Intel Core · Gen " + (intel.length === 3 ? "1" : intel.startsWith("1") ? intel.slice(0, 2) : intel[0]);
  if (/Intel Core Ultra/.test(name)) return "Intel Core Ultra";
  if (/Intel Core 2/.test(name)) return "Intel Core 2";
  if (/Intel Arc [AB]\d/.test(name)) return "Intel Arc";
  if (/Intel/.test(name)) return "Intel built-in";
  const ryzen = name.match(/Ryzen \d (\d)\d{3}/);
  if (ryzen) return "AMD Ryzen " + ryzen[1] + "000";
  return name.includes("Ryzen AI") ? "AMD Ryzen AI" : "AMD";
}

const plain = (s: string) => s.toLowerCase().replace(/graphics|[^a-z0-9]/g, "");
function matches(part: Part, query: string) {
  return [part.name, ...part.aliases].some((name) => plain(name).includes(query));
}
export function groupsFor(field: number, text: string) {
  const query = plain(text);
  if (field === 2) return new Map([["", memory.filter((name) => plain(name).includes(query))]]);
  const names = (field === 0 ? graphicsCards : processors).filter((part) => matches(part, query)).map((part) => part.name);
  return Map.groupBy(names.sort((a, b) => a.localeCompare(b, "en", { numeric: true })), family);
}
