import type { Told } from "../planet/motion.ts";
import type { Approach } from "./approach.ts";
import type { Sky } from "./moons/sky.ts";
import type { Hit, Play } from "./play.ts";
import type { Round } from "./round.ts";
import type { Side } from "./side.ts";
import type { Spin } from "./spin.ts";
import type { Walls } from "./walls.ts";
import type { Word } from "./words.ts";

/** What the page hears. */
export interface Heard extends Pick<Told, "isCovered" | "onSpread"> {
  /** The word whose tower or wall is open, or those that a moon joins whose wall is. None: nothing is. */
  onOpen(words: Word[]): void;
  /** What could become the sentence: what is open, or else what somebody has caught. */
  onOffer(words: Word[]): void;
  /** A cover was pressed. */
  onGame(hit: Hit): void;
  /** For whoever listens instead of looking. */
  onTell(text: string): void;
  onCursor(cursor: string): void;
  /** Somebody turns or comes nearer. */
  onSteer(): void;
  /** On a phone: which level one is on, counted from the outside. */
  onLevel(level: number): void;
}
/** Everything that a hand or a key can do something to. */
export interface Parts {
  play: Play;
  heard: Heard;
  round: Round;
  /** The same as `round`, on a phone. */
  side: Side | null;
  spin: Spin;
  walls: Walls;
  approach: Approach;
  sky: Sky;
}
