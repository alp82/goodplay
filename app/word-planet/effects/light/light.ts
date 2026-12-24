import type { Moment, Sight } from "../../moments.ts";
import type { Pass } from "../../paint/glass.ts";
import type { Moving } from "../moving.ts";
import { Glint } from "./glint.ts";
import { Hair } from "./hair.ts";
import { Lines } from "./lines.ts";
import { Rings } from "./ring.ts";

/** The energy of the planet, as light: on its edge, on the cover that somebody means, and between moons that meet or part. What rests stands still, and without movement there is none of it. */
export class Light {
  readonly #hair = new Hair();
  readonly #glint = new Glint();
  readonly #rings = new Rings();
  readonly #below = new Lines();
  readonly #above = new Lines();

  get passes(): Pass[] {
    return [this.#below, this.#above, this.#glint];
  }
  hear(moment: Moment): void {
    this.#rings.hear(moment);
  }
  tick(sight: Sight, { runs }: Moving): void {
    const { glass, calm } = sight;
    if (calm) return;
    this.#below.begin();
    this.#hair.tick(sight, runs);
    this.#hair.put(this.#below, sight);
    if (!this.#below.isEmpty) glass.under("ground", this.#below);
    this.#glint.tick(sight);
    if (this.#glint.isSeen) glass.add(this.#glint);
    this.#above.begin();
    this.#rings.tick(sight);
    this.#rings.put(this.#above, sight);
    if (!this.#above.isEmpty) glass.add(this.#above);
  }
}
