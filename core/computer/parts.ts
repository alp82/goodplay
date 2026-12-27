import type { Computer } from "./index.ts";

export interface Part {
  name: string;
  kind: "desktop" | "laptop" | "integrated";
  step: number;
  aliases: string[];
}

function group(kind: Part["kind"], step: number, prefix: string, models: string): Part[] {
  return models.split(", ").map((model) => {
    const base = prefix + " " + model;
    const name = kind === "laptop" && /GeForce|Radeon RX/.test(prefix) ? base + " Laptop" : base;
    const aliases = [name.replace(/^NVIDIA GeForce |^AMD |^Intel /, "")];
    if (name.endsWith(" Laptop")) aliases.push(base + " Mobile", base + " Laptop GPU", base + " Max-Q");
    if (kind === "laptop" && /RTX/.test(prefix)) aliases.push(base.replace("NVIDIA GeForce ", "") + "M");
    if (prefix === "AMD Ryzen" || prefix === "Intel Core") aliases.push(model);
    return { kind, step, name, aliases };
  });
}

export const graphicsCards: Part[] = [
  ...group("desktop", 1, "NVIDIA GeForce", "6600, 6800, 7800, 8800 GT, 9600 GT, GT 240, GT 440, GT 610, GT 630, GT 640, GT 710, GT 730, GTS 250, GTS 450"),
  ...group(
    "desktop",
    2,
    "NVIDIA GeForce GTX",
    "260, 460, 470, 480, 550 Ti, 560, 560 Ti, 570, 580, 650, 650 Ti, 660, 660 Ti, 670, 680, 745, 750, 750 Ti, 760, 770, 950, 960, 1050, 1050 Ti",
  ),
  ...group("desktop", 2, "NVIDIA GeForce GT", "740, 1030"),
  ...group(
    "desktop",
    3,
    "NVIDIA GeForce GTX",
    "780, 780 Ti, 970, 980, 980 Ti, 1060, 1070, 1070 Ti, 1080, 1630, 1650, 1650 SUPER, 1660, 1660 SUPER, 1660 Ti",
  ),
  ...group("desktop", 3, "NVIDIA GeForce RTX", "2060, 3050"),
  ...group("desktop", 4, "NVIDIA GeForce GTX", "1080 Ti"),
  ...group(
    "desktop",
    4,
    "NVIDIA GeForce RTX",
    "2060 SUPER, 2070, 2070 SUPER, 2080, 2080 SUPER, 2080 Ti, 3060, 3060 Ti, 3070, 3070 Ti, 3080, 3080 Ti, 3090, 3090 Ti, 4060, 4060 Ti, 4070, 4070 SUPER, 4070 Ti, 4070 Ti SUPER, 4080, 4080 SUPER, 4090, 5050, 5060, 5060 Ti, 5070, 5070 Ti, 5080, 5090",
  ),
  ...group("laptop", 1, "NVIDIA GeForce", "GT 520M, GT 630M, 820M, 920M, 940M"),
  ...group("laptop", 2, "NVIDIA GeForce", "MX150, MX250, MX350, MX450, GTX 850M, GTX 950M, GTX 960M, GTX 970M, GTX 1050, GTX 1050 Ti"),
  ...group("laptop", 3, "NVIDIA GeForce GTX", "1060, 1070, 1080, 1650, 1650 Ti, 1660 Ti"),
  ...group("laptop", 3, "NVIDIA GeForce RTX", "2050, 2060, 3050, 3050 Ti, 3060"),
  ...group(
    "laptop",
    4,
    "NVIDIA GeForce RTX",
    "2070, 2080, 3070, 3070 Ti, 3080, 3080 Ti, 4050, 4060, 4070, 4080, 4090, 5050, 5060, 5070, 5070 Ti, 5080, 5090",
  ),
  ...group("desktop", 1, "AMD Radeon HD", "2400, 2600 XT, 3850, 3870, 5450, 5670, 6570"),
  ...group("desktop", 2, "AMD Radeon HD", "5750, 5770, 5850, 5870, 6670, 6850, 6870, 6950, 7750, 7770, 7790, 7850, 7870, 7950"),
  ...group("desktop", 2, "AMD Radeon", "R7 250, R7 260X, R7 265, R7 360, R7 370, R9 270, R9 280, R9 380, RX 460, RX 550, RX 560"),
  ...group(
    "desktop",
    3,
    "AMD Radeon",
    "HD 7970, R9 280X, R9 290, R9 290X, R9 390, R9 390X, RX 470, RX 480, RX 570, RX 580, RX 590, RX Vega 56, RX Vega 64, RX 5500 XT, RX 5600 XT, RX 5700, RX 6400, RX 6500 XT",
  ),
  ...group(
    "desktop",
    4,
    "AMD Radeon RX",
    "5700 XT, 6600, 6600 XT, 6650 XT, 6700, 6700 XT, 6750 XT, 6800, 6800 XT, 6900 XT, 6950 XT, 7600, 7600 XT, 7700 XT, 7800 XT, 7900 GRE, 7900 XT, 7900 XTX, 9060 XT, 9070 GRE, 9070, 9070 XT",
  ),
  ...group("laptop", 3, "AMD Radeon RX", "5500M, 5600M, 6500M"),
  ...group("laptop", 4, "AMD Radeon RX", "6600M, 6700M, 6800M, 7600S, 7700S, 7900M"),
  ...group("desktop", 2, "Intel Arc", "A310"),
  ...group("desktop", 3, "Intel Arc", "A380, A580"),
  ...group("desktop", 4, "Intel Arc", "A750, A770, B570, B580"),
  ...group("integrated", 1, "Intel HD Graphics", "2000, 2500, 3000, 4000, 4400, 4600, 5000, 520, 530, 620, 630"),
  ...group("integrated", 1, "Intel UHD Graphics", "600, 610, 620, 630, 730, 770"),
  ...group("integrated", 2, "Intel", "Iris Plus, Iris Xe, Iris Xe 80EU, Iris Xe 96EU, Arc 7-Core, Arc 8-Core"),
  ...group("integrated", 3, "Intel Arc", "130V, 140V"),
  ...group("integrated", 1, "AMD Radeon", "Vega 3, 610M"),
  ...group("integrated", 2, "AMD Radeon", "Vega 6, Vega 7, Vega 8, Vega 10, Vega 11, 660M, 680M, 740M, 760M, 780M, 880M"),
  ...group("integrated", 3, "AMD Radeon", "890M"),
  ...group("integrated", 4, "AMD Radeon", "8050S, 8060S"),
];

export const processors: Part[] = [
  ...group("desktop", 1, "Intel Core", "2 Duo E4500, 2 Duo E6600, 2 Duo E8400, 2 Quad Q8400, i3-530, i3-540, i3-560, i3-2100, i3-2120, i3-3220, i3-3240, i5-660"),
  ...group(
    "desktop",
    2,
    "Intel Core",
    "i3-4130, i3-4160, i3-6100, i3-6300, i3-7100, i5-750, i5-760, i5-2300, i5-2400, i5-2500, i5-2500K, i5-3450, i5-3470, i5-3570K, i5-4430, i5-4460, i5-4590, i5-4670K, i5-4690, i5-4690K, i5-6400, i5-6500, i5-6600, i5-6600K, i5-7400, i5-7500, i7-870, i7-2600K, i7-3770, i7-3770K",
  ),
  ...group(
    "desktop",
    3,
    "Intel Core",
    "i3-8100, i3-8350K, i3-9100F, i3-10100, i3-12100F, i3-13100, i3-14100, i5-8400, i5-8500, i5-8600K, i5-9400F, i5-9600K, i5-10400, i5-10600K, i5-11400, i5-11600K, i7-4770, i7-4770K, i7-4790K, i7-6700, i7-6700K, i7-7700, i7-7700K, i7-8700, i7-8700K, i7-9700, i7-9700K",
  ),
  ...group(
    "desktop",
    4,
    "Intel Core",
    "i5-12400, i5-12600K, i5-13400, i5-13600K, i5-14400, i5-14600K, i7-10700, i7-10700K, i7-11700, i7-11700K, i7-12700, i7-12700K, i7-13700, i7-13700K, i7-14700, i7-14700K, i9-9900K, i9-10900K, i9-11900K, i9-12900K, i9-13900K, i9-14900K, Ultra 5 245K, Ultra 7 265K, Ultra 7 270K Plus, Ultra 9 285K",
  ),
  ...group("laptop", 1, "Intel Core", "i3-2310M, i5-3230M, i5-4360U, i5-5200U, i5-6200U, i5-7200U"),
  ...group("laptop", 2, "Intel Core", "i5-8250U, i5-8265U, i5-10210U, i7-7700HQ, i7-8550U"),
  ...group("laptop", 3, "Intel Core", "i5-9300H, i5-10300H, i5-1135G7, i5-1235U, i5-1240P, i5-1335U, i7-8750H, i7-9750H, i7-10750H, i7-1165G7, i7-1260P"),
  ...group(
    "laptop",
    4,
    "Intel Core",
    "i5-12500H, i7-11800H, i7-12700H, i7-13700H, i9-13900HX, i9-14900HX, Ultra 5 125H, Ultra 7 155H, Ultra 7 258V, Ultra 9 285H",
  ),
  ...group("desktop", 1, "AMD", "Athlon 64 X2 6000+, Athlon II X2 250"),
  ...group(
    "desktop",
    2,
    "AMD",
    "Phenom II X4 940, Phenom II X4 955, Phenom II X4 965, FX-4300, FX-4350, FX-6300, FX-6350, FX-8300, FX-8320, FX-8350, FX-8370, FX-9590",
  ),
  ...group("desktop", 2, "AMD Ryzen", "3 1200, 3 1300X, 3 2200G, 3 2300X, 3 3200G"),
  ...group(
    "desktop",
    3,
    "AMD Ryzen",
    "3 3100, 3 3300X, 5 1400, 5 1500X, 5 1600, 5 1600X, 5 2400G, 5 2600, 5 2600X, 5 3400G, 5 3600, 5 3600X, 5 5500, 7 1700, 7 1800X, 7 2700, 7 2700X, 7 3700X",
  ),
  ...group(
    "desktop",
    4,
    "AMD Ryzen",
    "5 5600, 5 5600G, 5 5600X, 5 7500F, 5 7600, 5 7600X, 5 8600G, 5 9600X, 7 3800X, 7 5700G, 7 5700X, 7 5700X3D, 7 5800X, 7 5800X3D, 7 7700, 7 7700X, 7 7800X3D, 7 8700G, 7 9700X, 7 9800X3D, 7 9850X3D, 9 3900X, 9 5900X, 9 5950X, 9 7900X, 9 7950X, 9 7950X3D, 9 9900X, 9 9950X, 9 9950X3D",
  ),
  ...group("laptop", 2, "AMD Ryzen", "3 2200U, 5 2500U, 5 3500U"),
  ...group("laptop", 3, "AMD Ryzen", "5 4500U, 5 4600H, 5 5500U, 5 5600H, 5 6600H, 7 4800H, 7 5700U"),
  ...group("laptop", 4, "AMD Ryzen", "5 7640HS, 7 5800H, 7 6800H, 7 7840HS, 7 8845HS, 9 7940HS, 9 7945HX, AI 9 HX 370, AI Max+ 395"),
];

function spelling(name: string) {
  return name
    .toLowerCase()
    .replace(/\(r\)|\(tm\)|®|™|nvidia|geforce|intel|amd|radeon|graphics|gpu|core |\bmobile\b|\blaptop\b|\bmax-q\b/g, "")
    .replace(/[^a-z0-9+]/g, "");
}

/** Some laptop and desktop cards share a name. Never merge those two suggestions. */
export function findPart(parts: Part[], name: string): Part | null {
  const key = spelling(name);
  const laptop = /\b(laptop|mobile|max-q)\b/i.test(name);
  const found = parts.filter((p) => [p.name, ...p.aliases].some((n) => spelling(n) === key));
  if (laptop) return found.find((p) => p.kind === "laptop") ?? null;
  return found.find((p) => p.kind !== "laptop") ?? found[0] ?? null;
}

function preset(card: string, cpu: string, memory: number) {
  const graphics = findPart(graphicsCards, card);
  const processor = findPart(processors, cpu);
  if (!graphics || !processor) throw new Error(`Unknown part: ${card} or ${cpu}`);
  const computer: Computer = { graphics: graphics.step, processor: processor.step, memory };
  return { graphics, processor, computer };
}
/** From an old laptop to a strong gaming PC. `app/computer/kinds.ts` has their names. */
export const presets = [
  preset("UHD 620", "i5-8265U", 4),
  preset("Iris Xe", "i5-1135G7", 8),
  preset("GTX 1660", "Ryzen 5 3600", 16),
  preset("RTX 4070", "Ryzen 7 7800X3D", 32),
];
