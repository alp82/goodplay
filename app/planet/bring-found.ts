import { askCatalog } from "../components/line/ask.ts";
import type { Choice } from "../computer/parts.ts";
import { ask } from "../computer/store.ts";
import type { PlanetGround } from "./stage";

/** What an address shows on the planet, for somebody's computer if they have one. */
export const bringFound = (search: string, pc: Choice | null): Promise<PlanetGround | null> =>
  pc ? ask(`/found${search}`, pc, new AbortController().signal) : askCatalog(`/games/found${search}`);
