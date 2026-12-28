import { SHOW } from "./address.ts";
import type { Order } from "./strength.ts";

/** Nineteen bases fit at 2450 × 962. Allow another at the edge during a turn. */
const DISTANCE = 19;
/** Even a short window opens to five columns of two. */
const DEPTH = 10;
const EMPTY = 255;
/** A replacement must be a clear example, close to the fifth game's fit. */
const [FLOOR, DROP] = [145, 18];
/** Keep the big cover familiar even when a small game fits unusually well. */
const [FAMILIAR, LESS] = [0.8, 0.5];
/** A clear advantage can move a game up by six places at most. */
const CAP = 96;
const STEP = 16;

type Data = Pick<Order, "ids" | "fame">;
type Turn = (id: number) => number;

/** Each candidate is a position in the wall. Ten positions fit in a bit mask.
 * The order of the words is the one left after closing the gaps in the wheel. */
class Round {
  readonly words: number[] = [];
  readonly lists: number[][];
  readonly fit: Uint8Array;
  readonly tier: Uint8Array;
  readonly preference: Uint8Array;
  readonly allowed: Uint16Array;
  readonly tried: Uint16Array;
  readonly chosen: Uint16Array;
  /** For each game, the words where it has won a place so far. */
  readonly held: (number[] | undefined)[];
  readonly scores = new Int16Array(DEPTH);
  readonly queue: number[] = [];

  constructor(lists: number[][], data: Data, about: Uint8Array, turnOf?: Turn) {
    this.lists = lists;
    this.held = new Array(data.ids.length);
    for (let word = 0; word < lists.length; word++) if (lists[word]!.length) this.words.push(word);
    const n = this.words.length;
    this.fit = new Uint8Array(n * DEPTH);
    this.tier = new Uint8Array(n * DEPTH);
    this.preference = new Uint8Array(n * DEPTH).fill(EMPTY);
    this.allowed = new Uint16Array(n);
    this.tried = new Uint16Array(n);
    this.chosen = new Uint16Array(n);
    for (let at = 0; at < n; at++) {
      this.prepare(at, data, about, turnOf);
      this.queue.push(at);
    }
  }

  /** Fit is already computed by the catalog. Only the neighbours depend on the filter.
   * Insert up to ten games in preference order, with wall position breaking ties. */
  prepare(at: number, { ids }: Data, about: Uint8Array, turnOf?: Turn): void {
    const n = this.words.length;
    const start = at * DEPTH;
    const line = (by: number) => this.words[(at + by + 2 * n) % n]! * ids.length;
    const own = line(0);
    const rows = this.lists[this.words[at]!]!;
    const floor = Math.max(FLOOR, about[own + rows[Math.min(SHOW, rows.length) - 1]!]! - DROP);
    const left = line(-1), right = line(1);
    const before = n > 2 ? line(-2) : left, after = n > 2 ? line(2) : right;
    const { scores } = this;
    let count = 0;
    for (let pos = 0; pos < Math.min(rows.length, DEPTH); pos++) {
      const row = rows[pos]!;
      const fit = about[own + row]!;
      if (pos >= SHOW && fit < floor) continue;
      this.allowed[at]! |= 1 << pos;
      this.fit[start + pos] = fit;
      if (turnOf) this.tier[start + pos] = turnOf(ids[row]!);
      const other = Math.max(about[left + row]!, about[right + row]!, about[before + row]!, about[after + row]!);
      const score = pos * STEP - Math.min(CAP, Math.max(0, fit - other));
      let i = count++;
      while (i > 0 && scores[i - 1]! > score) {
        scores[i] = scores[i - 1]!;
        this.preference[start + i] = this.preference[start + i - 1]!;
        i--;
      }
      scores[i] = score;
      this.preference[start + i] = pos;
    }
  }

  near(at: number, other: number): boolean {
    const gap = Math.abs(at - other);
    return gap <= DISTANCE || this.words.length - gap <= DISTANCE;
  }

  /** Stronger fit wins, then earlier wall position, then earlier word. The displaced
   * word gets another turn. Each candidate is proposed at most once. */
  claim(at: number, pos: number, row: number): boolean {
    const held = (this.held[row] ??= []);
    const fit = this.fit[at * DEPTH + pos]!;
    for (const other of held) {
      if (!this.near(at, other)) continue;
      const place = this.lists[this.words[other]!]!.indexOf(row);
      const diff = this.fit[other * DEPTH + place]! - fit;
      if (diff > 0 || (diff === 0 && (place < pos || (place === pos && other < at)))) return false;
    }
    for (let i = 0; i < held.length;) {
      const other = held[i]!;
      if (!this.near(at, other)) {
        i++;
        continue;
      }
      const place = this.lists[this.words[other]!]!.indexOf(row);
      this.chosen[other]! &= ~(1 << place);
      this.queue.push(other);
      held.splice(i, 1);
    }
    this.chosen[at]! |= 1 << pos;
    held.push(at);
    return true;
  }

  /** Keep as many places per computer performance tier as the original five. */
  fill(at: number): void {
    const start = at * DEPTH;
    const rows = this.lists[this.words[at]!]!;
    let kept = this.chosen[at]!;
    for (let slot = 0; slot < Math.min(SHOW, rows.length); slot++) {
      const tier = this.tier[start + slot]!;
      for (let i = start; i < start + DEPTH; i++) {
        const pos = this.preference[i]!;
        if (pos === EMPTY) break;
        if (this.tier[start + pos] !== tier) continue;
        const bit = 1 << pos;
        if (kept & bit) {
          kept &= ~bit;
          break;
        }
        if (this.tried[at]! & bit) continue;
        this.tried[at]! |= bit;
        if (this.claim(at, pos, rows[pos]!)) break;
      }
    }
  }

  /** The large cover should be familiar. If none of the winners qualify, prefer
   * an unclaimed alternative, then repeat the original leader. */
  leader(at: number, rows: number[], fame: Float32Array): number {
    const lead = Math.max(FAMILIAR, fame[rows[0]!]! - LESS);
    const start = at * DEPTH;
    const known = (pos: number) => this.tier[start + pos] === this.tier[start] && (pos === 0 || fame[rows[pos]!]! >= lead);
    for (let i = start; i < start + DEPTH; i++) {
      const pos = this.preference[i]!;
      if (pos === EMPTY) break;
      if ((this.chosen[at]! & (1 << pos)) && known(pos)) return pos;
    }
    for (let pos = 0; pos < Math.min(rows.length, DEPTH); pos++) {
      if ((this.allowed[at]! & (1 << pos)) && known(pos) && !this.held[rows[pos]!]?.some(other => this.near(at, other))) return pos;
    }
    return 0;
  }

  write(at: number, fame: Float32Array, ranks: Uint8Array): void {
    const word = this.words[at]!;
    const rows = this.lists[word]!;
    const start = at * DEPTH;
    const first = this.leader(at, rows, fame);
    ranks[word * SHOW] = first;
    let used = 1 << first;
    for (let slot = 1; slot < Math.min(SHOW, rows.length); slot++) {
      const tier = this.tier[start + slot]!;
      // If no good replacement remains, repeat a game from the original five.
      for (let i = 0; i < DEPTH + SHOW; i++) {
        const pos = i < DEPTH ? this.preference[start + i]! : i - DEPTH;
        if (pos === EMPTY || this.tier[start + pos] !== tier || (used & (1 << pos))) continue;
        if (i < DEPTH && !(this.chosen[at]! & (1 << pos))) continue;
        ranks[word * SHOW + slot] = pos;
        used |= 1 << pos;
        break;
      }
    }
  }
}

export function towerRanks(lists: number[][], data: Data, about: Uint8Array, turnOf?: Turn): Uint8Array {
  const round = new Round(lists, data, about, turnOf);
  for (let i = 0; i < round.queue.length; i++) round.fill(round.queue[i]!);
  const ranks = new Uint8Array(lists.length * SHOW).fill(EMPTY);
  for (let at = 0; at < round.words.length; at++) round.write(at, data.fame, ranks);
  return ranks;
}
