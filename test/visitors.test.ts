import { expect, test } from "vitest";
import { READS_WITHIN, watch, type Watched } from "../cli/visitors.ts";

/** Runs until the time is over. What the site says can depend on the time, in milliseconds. */
async function run(until: number, { isUp = () => true, hasRead = () => true, isRestart = false }: { isUp?: (at: number) => boolean; hasRead?: (at: number) => boolean; isRestart?: boolean }) {
  const stop = new AbortController();
  const said: { at: number; well: boolean }[] = [];
  const lines: string[] = [];
  let at = 0;
  let reads = 0;
  const watched: Watched = {
    signal: stop.signal, isRestart, now: () => at,
    answers: async () => isUp(at),
    hasRead: async () => ((reads += 1), hasRead(at)),
    isWell: (well) => void ((said.at(-1)?.well ?? false) !== well && said.push({ at, well })),
    log: (line) => void lines.push(line),
    pause: async (milliseconds) => {
      at += milliseconds;
      if (at > until) stop.abort();
    },
  };
  await watch(watched);
  return { said, lines, reads };
}
const HOUR = 3_600_000;

test("a new container gets visitors once it has read and worked out everything", async () => {
  expect(await run(HOUR, { isUp: (at) => at >= 1_000, hasRead: (at) => at >= 4_000 })).toMatchObject({ said: [{ at: 4_000, well: true }], lines: [] });
});

test("when they can't be read, visitors come all the same after a while", async () => {
  const { said, lines } = await run(HOUR, { isUp: (at) => at >= 1_000, hasRead: () => false });
  expect(said).toEqual([{ at: 1_000 + READS_WITHIN, well: true }]);
  expect(lines).toHaveLength(1);
});

test("a database that fails later takes no visitors away, and nobody asks any more", async () => {
  expect(await run(HOUR, { hasRead: (at) => at === 0 })).toMatchObject({ said: [{ at: 0, well: true }], reads: 1 });
});

test("a container that starts again waits for nothing but its server", async () => {
  expect(await run(HOUR, { isUp: (at) => at >= 1_000, hasRead: () => false, isRestart: true })).toMatchObject({ said: [{ at: 1_000, well: true }], reads: 0 });
});

test("a server that doesn't answer twice in a row gets no visitors until it does", async () => {
  const { said } = await run(HOUR, { isUp: (at) => at < 60_000 || at >= 180_000 });
  expect(said).toEqual([{ at: 0, well: true }, { at: 90_000, well: false }, { at: 180_000, well: true }]);
});

test("once visitors have been turned away, the first answer lets them in again promptly", async () => {
  const { said } = await run(HOUR, { isUp: (at) => at < 60_000 || at >= 90_200 });
  expect(said.at(-1)).toEqual({ at: 90_500, well: true });
});
