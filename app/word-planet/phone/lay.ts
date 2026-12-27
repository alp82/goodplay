import { AT_SIDE, type Best, type Block, type Laid, layFace } from "../columns.ts";
import type { Places } from "../places.ts";

/** How long a group is on the round of the whole planet: so much for any, and so much more for each word, up to so many. */
const [LEAST, EACH, COUNTED] = [96, 13, 9];
/** So many of its best games look for a place at the edge first, three behind each other. */
const LOTS = 9;

/** Where the groups lie around the whole planet, and the covers on it. `best` are the covers that speak for each group. */
export function layWhole(round: Places, best: Best[][]): Laid {
  let span = 0;
  for (const [g, block] of round.blocks.entries()) {
    const { from, to } = block.land;
    [block.start, block.long] = [span, LEAST + EACH * Math.min(COUNTED, to - from)];
    span += block.long;
    block.lots = lotsOf(block, best[g]!);
  }
  return { span, cells: [], face: layFace(round, span, AT_SIDE), onEdge: new Uint16Array(0) };
}
function lotsOf({ long }: Block, best: Best[]): Block["lots"] {
  const columns = LOTS / 3;
  return best.slice(0, LOTS).map((one, at) => ({ ...one, x: (Math.floor(at / 3) - (columns - 1) / 2) * (long / columns), row: at % 3 }));
}
