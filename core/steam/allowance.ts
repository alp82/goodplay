import { mkdir, open, unlink } from "node:fs/promises";
import { join } from "node:path";

/**
 * One anonymous byte per call, before asking. O_APPEND also counts simultaneous
 * processes on the same volume. Any rolling day touches at most 25 UTC hours.
 */
export async function takeLibraryCall(folder = process.env.GOODPLAY_STEAM_CALLS || ".steam-calls", now = Date.now()) {
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const hour = Math.floor(now / 3_600_000);
  const file = await open(join(folder, String(hour)), "a", 0o600);
  try {
    if ((await file.stat()).size >= 100) return false;
    await file.write(".");
    await file.sync();
    const { size } = await file.stat();
    if (size === 1) await unlink(join(folder, String(hour - 48))).catch(() => undefined);
    return size <= 100;
  } finally {
    await file.close();
  }
}
