/** How often the site is asked whether it answers: while starting or out of rotation, and while serving. */
const [ASKS_AT_START, ASKS_LATER] = [500, 30_000];
/** So often in a row it may not answer. */
const MISSES = 2;
/**
 * So long a new container waits for its fingerprints and for the order of the
 * games on every word. The one before it goes on meanwhile. After that visitors
 * come all the same, and the pages say themselves that they can't be loaded, or
 * are a list instead of a planet. On a very busy computer, with a database that
 * didn't answer at first, it took a quarter as long. The image and
 * Coolify give a new version ten minutes. Five of them can go by until the
 * old upkeep lets go, and the rest has to do for the migration, too.
 */
export const READS_WITHIN = 120_000;

export interface Watched {
  signal: AbortSignal;
  /** Whether the local server answers. */
  answers: () => Promise<boolean>;
  /** Whether it has read all fingerprints, and has everything that it works out from them for all pages. */
  hasRead: () => Promise<boolean>;
  /** This container had visitors before. Then no other one has them now, and nobody waits for anything. */
  isRestart: boolean;
  /** Lets visitors in, or keeps them away. */
  isWell: (yes: boolean) => void;
  log: (line: string) => void;
  pause: (milliseconds: number) => Promise<void>;
  now?: () => number;
}

/** Decides when a site gets visitors. Once it has them, only a server that doesn't answer any more takes them away, and never a database. */
export async function watch({ signal, answers, hasRead, isRestart, isWell, log, pause, now = () => performance.now() }: Watched): Promise<void> {
  let hasVisitors = false;
  /** Since when it answers. */
  let since: number | null = null;
  const mayCome = async () => {
    if (hasVisitors || isRestart || (await hasRead())) return true;
    since ??= now();
    if (now() - since < READS_WITHIN) return false;
    log("Not everything is read and worked out yet. Visitors come all the same.");
    return true;
  };
  for (let misses = 0; !signal.aborted; await pause(hasVisitors && misses < MISSES ? ASKS_LATER : ASKS_AT_START)) {
    misses = (await answers()) ? 0 : misses + 1;
    if (misses === 0 && !(await mayCome())) continue;
    if (signal.aborted) return;
    if (misses === 0) hasVisitors = true;
    if (misses === 0 || misses >= MISSES) isWell(misses === 0);
  }
}
