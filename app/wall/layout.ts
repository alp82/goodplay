import type { CoverSize } from "./cover-size.ts";

export interface Place {
  /** The first column and row it covers, counted from 1. */
  column: number;
  row: number;
  /** How many columns it covers. */
  span: number;
  /** How many rows it covers. */
  down: number;
  /** It has the whole width to itself, so its words stand beside the cover and not below. */
  alone?: boolean;
}

export interface WallLayout {
  columns: number;
  rows: number;
  /** In the order of the games. */
  places: Place[];
  /** Cells that stay empty with a cover below them. */
  holes: number;
}

export type Screen = "phone" | "tablet" | "desk";

type BySize = Record<CoverSize, number>;

/** With covers of only one size: how many stand in a row. The one that leaves no row half empty wins. */
const IN_A_ROW: Record<Screen, Record<CoverSize, number[]>> = {
  phone: { 1: [3], 2: [2], 3: [2], 4: [1] },
  tablet: { 1: [6, 5], 2: [4], 3: [4], 4: [3] },
  desk: { 1: [8, 6, 7], 2: [6, 8], 3: [6, 5], 4: [4] },
};

/** How many columns a wall of mixed sizes may have. */
interface Limits {
  fewest: number;
  /** By the smallest cover on the wall, which has to stay readable. */
  most: BySize;
  /** The same for small covers that have a note below them. */
  mostWithNotes: number;
  /** How many rows a wall may have for each column before it takes more columns. */
  height: number;
}

const SPANS: BySize = { 1: 1, 2: 2, 3: 3, 4: 4 };

const LIMITS: Record<Exclude<Screen, "phone">, Limits> = {
  tablet: {
    fewest: 5,
    most: { 1: 7, 2: 10, 3: 13, 4: 12 },
    mostWithNotes: 6,
    height: 1.4,
  },
  desk: {
    fewest: 8,
    most: { 1: 12, 2: 16, 3: 18, 4: 16 },
    mostWithNotes: 9,
    height: 0.6,
  },
};

export interface WallWishes {
  /** The covers have more to say than a name and a score, so the small ones get more width. */
  withNotes?: boolean;
  /** Someone asked for this order, so a gap is better than a game that stands far from its place. */
  inOrder?: boolean;
  /** So many columns and no other number, so that a cover that keeps its size is as wide as on another wall. */
  columns?: number;
}

/** What an empty cell inside the wall costs, against covers that hang far from their place. */
const PER_HOLE = 60;
const ATTEMPTS = 100;
/** How often it starts over when a gap is left, because that is where trying longer helps. */
const ROUNDS = 3;
/** Within so many places a game is still about where someone looks for it. */
const NEARBY = 4;
const REMEMBER = 2_000;
const remembered = new Map<string, WallLayout>();

/**
 * Hangs covers of different sizes so that no gap stays between them and the
 * order stays close to the list's. The first game always hangs top left.
 *
 * It fills the highest free spot with one of the next games that fit, tries
 * that in a few hundred ways and keeps the best. The same sizes always give
 * the same wall, so the server and the browser agree.
 *
 * A phone is too narrow for that. There the covers go into bands, and every
 * band is only as high as it needs to be.
 */
export function layoutWall(sizes: CoverSize[], screen: Screen, { withNotes = false, inOrder = false, columns }: WallWishes = {}): WallLayout {
  const key = `${screen} ${withNotes} ${inOrder} ${columns} ${sizes.join("")}`;
  const known = remembered.get(key);
  if (known) return known;
  if (remembered.size >= REMEMBER) remembered.clear();
  const layout = findLayout(sizes, screen, { withNotes, inOrder, columns });
  remembered.set(key, layout);
  return layout;
}

/** How many columns a wall of these covers gets, for another wall to have as many. None when all are of one size, because even rows have cells of their own. */
export function columnsOf(sizes: CoverSize[], screen: Screen, wishes?: WallWishes): number | undefined {
  return new Set(sizes).size > 1 ? layoutWall(sizes, screen, wishes).columns : undefined;
}

/** With more gaps than this a wall looks broken, and then its covers may rather change their width. */
const FEW_HOLES = 1;

/** The wall for one side, with as many columns as the one for both. So only a cover whose size changes gets wider or narrower. */
export function layoutLike(usual: CoverSize[], sizes: CoverSize[], screen: Screen, wishes?: WallWishes): WallLayout {
  const like = layoutWall(sizes, screen, { ...wishes, columns: columnsOf(usual, screen, wishes) });
  return like.holes > FEW_HOLES ? layoutWall(sizes, screen, wishes) : like;
}

/** Which games a page may leave out for a wall without gaps. */
interface Choice {
  /** So many from the start of the list always hang. */
  keep: number;
  /** At least so many hang altogether. */
  least: number;
}

/** More than this many left out from the middle would be another list. */
const MOST_SKIPPED = 3;

/**
 * Which of these games fill a computer's wall to a straight lower edge, where
 * the page may choose. The list ends earlier if that is enough, otherwise some
 * near its end are skipped. If nothing helps, it takes what comes closest.
 */
export function fillWall(sizes: CoverSize[], { keep, least }: Choice, wishes: WallWishes = {}): number[] {
  const all = sizes.map((_, game) => game);
  let best = { games: all, empty: Infinity };
  for (let count = sizes.length; count >= Math.min(least, sizes.length) && best.empty > 0; count--) {
    const empty = emptyShare(layoutWall(sizes.slice(0, count), "desk", wishes));
    if (empty < best.empty) best = { games: all.slice(0, count), empty };
  }
  if (best.empty === 0) return best.games;
  const limits = limitsOf("desk", wishes);
  for (let skipped = 1; skipped <= Math.min(MOST_SKIPPED, sizes.length - least); skipped++) {
    for (const without of combinations(all.slice(keep).reverse(), skipped)) {
      const games = all.filter((game) => !without.includes(game));
      const left = games.map((game) => sizes[game]!);
      // The first question is quick to answer and mostly has the answer no.
      if (fillsExactly(left, limits, wishes.columns) && emptyShare(layoutWall(left, "desk", wishes)) === 0) return games;
    }
  }
  return best.games;
}

function combinations<Item>(items: Item[], count: number): Item[][] {
  if (count === 0) return [[]];
  return items.flatMap((item, index) => combinations(items.slice(index + 1), count - 1).map((rest) => [item, ...rest]));
}

function fillsExactly(sizes: CoverSize[], limits: Limits, columns?: number): boolean {
  const { spans, cells, from, to } = measure(sizes, limits, columns);
  for (let count = from; count <= to; count++) {
    if (cells % count !== 0) continue;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      if (hang(spans, count, choices(attempt, count))?.below === 0) return true;
    }
  }
  return false;
}

/** How much of a wall no cover hangs on, in rows. */
export function emptyShare({ columns, rows, places }: WallLayout): number {
  return columns === 0 ? 0 : rows - places.reduce((sum, { span, down }) => sum + span * down, 0) / columns;
}

function limitsOf(screen: keyof typeof LIMITS, { withNotes }: WallWishes): Limits {
  const limits = LIMITS[screen];
  return withNotes ? { ...limits, most: { ...limits.most, 1: limits.mostWithNotes } } : limits;
}

/** How much room these covers take, and with how many columns to try. */
function measure(sizes: CoverSize[], limits: Limits, columns?: number) {
  const spans = sizes.map((size) => SPANS[size]);
  const cells = spans.reduce((sum, span) => sum + span * span, 0);
  if (columns) return { spans, cells, wanted: columns, from: columns, to: columns };
  const fewest = Math.max(limits.fewest, ...spans);
  const most = Math.max(limits.most[Math.min(...sizes) as CoverSize], fewest);
  const wanted = Math.min(most, Math.max(fewest, Math.round(Math.sqrt(cells / limits.height))));
  return { spans, cells, wanted, from: Math.max(fewest, wanted - 3), to: Math.min(most, wanted + 3) };
}

function findLayout(sizes: CoverSize[], screen: Screen, wishes: WallWishes): WallLayout {
  const [first] = sizes;
  if (first === undefined) return { columns: 1, rows: 0, places: [], holes: 0 };
  const phone = screen === "phone";
  if (sizes.every((size) => size === first)) return evenRows(sizes.length, SPANS[first], IN_A_ROW[screen][first], !phone);
  if (phone) return bands(sizes);
  const { spans, cells, wanted, from, to } = measure(sizes, limitsOf(screen, wishes), wishes.columns);

  let best: { layout: WallLayout; cost: number } | null = null;
  for (let round = 0; round < ROUNDS && (!best || best.layout.holes > 0); round++) {
    for (let columns = from; columns <= to; columns++) {
      const lastRow = columns * Math.ceil(cells / columns) - cells;
      for (let attempt = round * ATTEMPTS; attempt < (round + 1) * ATTEMPTS; attempt++) {
        const most = best ? best.cost / PER_HOLE : Infinity;
        const hung = hang(spans, columns, choices(attempt, columns), most);
        if (!hung) continue;
        const { layout, below, deepest } = hung;
        const gaps =
          layout.holes * PER_HOLE +
          Math.max(0, below - lastRow) * 12 +
          (lastRow / columns) * 40 +
          (deepest / columns) * 240 +
          Math.abs(columns - wanted) * 10;
        // Few get this far, and what follows takes the most time.
        if (best && gaps >= best.cost) continue;
        hangInOrder(spans, layout.places);
        const moved = distances(layout.places);
        const cost =
          gaps +
          moved.reduce((sum, places) => sum + places, 0) * 0.4 +
          (wishes.inOrder ? Math.max(0, Math.max(...moved) - NEARBY) ** 2 * 8 : 0);
        if (!best || cost < best.cost) best = { layout, cost };
      }
    }
  }
  return best!.layout;
}

function evenRows(count: number, span: number, inRow: number[], squareCells: boolean): WallLayout {
  const perRow = inRow.find((choice) => count % choice === 0) ?? inRow[0]!;
  const down = squareCells ? span : 1;
  const places = Array.from({ length: count }, (_, index) => ({
    column: (index % perRow) * span + 1,
    row: Math.floor(index / perRow) * down + 1,
    span,
    down,
  }));
  return { columns: perRow * span, rows: Math.ceil(count / perRow) * down, places, holes: 0 };
}

const BAND_COLUMNS = 6;
/** A third, a half, two thirds and all of a phone's width. */
const BAND_SPANS: BySize = { 1: 2, 2: 3, 3: 4, 4: 6 };

/**
 * Four bands fill the width of a phone: one of the biggest, a big one with two
 * small ones stacked beside it, two medium ones, or three small ones.
 */
function bands(all: CoverSize[]): WallLayout {
  // A big one needs small ones beside it. Among nothing smaller, two of them share a band.
  const sizes = all.every((size) => size >= 3) ? all.map((size): CoverSize => (size === 3 ? 2 : size)) : all;
  const waiting: Record<CoverSize, number[]> = { 1: [], 2: [], 3: [], 4: [] };
  sizes.forEach((size, game) => waiting[size].push(game));
  const places = new Array<Place>(sizes.length);
  let row = 1;
  const put = (game: number, place: Partial<Place>) => {
    places[game] = { column: 1, row, span: BAND_SPANS[sizes[game]!], down: 1, ...place };
  };
  const take = (size: CoverSize, count: number) => waiting[size].splice(0, count);

  const nextGame = () => {
    // What can't fill a band waits for the end, where a gap is normal.
    const enough: BySize = { 1: waiting[3].length > 0 ? 1 : 3, 2: 2, 3: 1, 4: 1 };
    const sizesLeft = ([1, 2, 3, 4] as const).filter((size) => waiting[size].length >= enough[size]);
    return sizesLeft.length > 0 ? Math.min(...sizesLeft.map((size) => waiting[size][0]!)) : null;
  };
  for (let game = nextGame(); game !== null; game = nextGame()) {
    const size = sizes[game]!;
    const spare = waiting[1].length - 2 * waiting[3].length;
    if (size === 4) {
      put(take(4, 1)[0]!, {});
    } else if (size === 2) {
      take(2, 2).forEach((medium, index) => put(medium, { column: 1 + index * 3 }));
    } else if (size === 3 || (spare < 3 && waiting[3].length > 0 && waiting[1].length > 1)) {
      const [big] = take(3, 1);
      const beside = waiting[1].length > 1 ? take(1, 2) : [];
      if (beside.length === 0) {
        put(big!, { alone: true });
      } else {
        // Whichever comes first in the list stands on the left.
        put(big!, { column: size === 3 ? 1 : 3, down: 2 });
        beside.forEach((small, index) => put(small, { column: size === 3 ? 5 : 1, row: row + index }));
        row++;
      }
    } else {
      take(1, 3).forEach((small, index) => put(small, { column: 1 + index * 2 }));
    }
    row++;
  }
  const [medium] = take(2, 1);
  if (medium !== undefined) {
    put(medium, {});
    take(1, 1).forEach((small) => put(small, { column: 4 }));
    row++;
  }
  const rest = take(1, 2);
  rest.forEach((small, index) => put(small, { column: 1 + index * 2 }));
  if (rest.length > 0) row++;
  return { columns: BAND_COLUMNS, rows: row - 1, places, holes: 0 };
}

/** Nobody chooses among more games than this. */
const REACH = 5;

/** Which of the next games that fit is taken. The first attempt always takes the next one. */
function choices(attempt: number, columns: number): (fitting: number) => number {
  if (attempt === 0) return () => 0;
  const reach = [2, 3, REACH][attempt % 3]!;
  let state = attempt * 7919 + columns;
  return (fitting) => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return Math.floor((state / 2 ** 32) * Math.min(fitting, reach));
  };
}

/**
 * Hangs one cover after the other. It gives up when more cells stay empty than
 * allowed. A page asks this some thousand times before a phone shows it, so it
 * goes through its lists by hand and looks at no more games than it needs.
 */
function hang(spans: number[], columns: number, choose: (fitting: number) => number, mostHoles = 0) {
  const filled = new Array<number>(columns).fill(0);
  const waiting = spans.map((_, index) => index);
  const lefts = new Array<number>(spans.length);
  const tops = new Array<number>(spans.length);
  const fitting = new Array<number>(REACH);
  let many = spans.length;
  let holes = 0;
  while (many > 0) {
    let left = 0;
    for (let column = 1; column < columns; column++) if (filled[column]! < filled[left]!) left = column;
    const top = filled[left]!;
    let width = 1;
    while (left + width < columns && filled[left + width] === top) width++;

    let fit = 0;
    for (let at = 0; at < many && fit < REACH; at++) if (spans[waiting[at]!]! <= width) fitting[fit++] = at;
    if (fit === 0) {
      // Nothing left is small enough for this spot, so it stays empty.
      const lift = Math.min(filled[left - 1] ?? Infinity, filled[left + width] ?? Infinity);
      for (let column = left; column < left + width; column++) filled[column] = lift;
      holes += width * (lift - top);
      if (holes > mostHoles) return null;
      continue;
    }
    const at = many === spans.length ? 0 : fitting[choose(fit)]!;
    const game = waiting[at]!;
    many--;
    for (let k = at; k < many; k++) waiting[k] = waiting[k + 1]!;
    const span = spans[game]!;
    lefts[game] = left;
    tops[game] = top;
    for (let column = left; column < left + span; column++) filled[column] = top + span;
  }
  const rows = Math.max(...filled);
  const below = filled.reduce((sum, height) => sum + rows - height, 0);
  const places = spans.map((span, game): Place => ({ column: lefts[game]! + 1, row: tops[game]! + 1, span, down: span }));
  return { layout: { columns, rows, places, holes }, below, deepest: rows - Math.min(...filled) };
}

const readingOrder = (a: Place, b: Place) => a.row - b.row || a.column - b.column;

/** Covers of the same size can change places without anyone seeing a difference, so among them the better place goes to the earlier game. */
function hangInOrder(spans: number[], places: Place[]) {
  for (const span of new Set(spans)) {
    const games = spans.flatMap((other, game) => (other === span ? [game] : []));
    const spots = games.map((game) => places[game]!).sort(readingOrder);
    games.forEach((game, index) => (places[game] = spots[index]!));
  }
}

/** How many places each game stands from where the list has it. */
function distances(places: Place[]): number[] {
  const inWall = places.map((place, game) => ({ place, game })).sort((a, b) => readingOrder(a.place, b.place));
  return inWall.map(({ game }, index) => Math.abs(game - index));
}
