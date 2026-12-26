import { mkdir, open, readdir, unlink } from "node:fs/promises";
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
    const before = (await file.stat()).size;
    if (before >= 100) return false;
    await file.write(".");
    await file.sync();
    const { size } = await file.stat();
    if (!before) await sweep(folder, hour);
    return size <= 100;
  } finally {
    await file.close();
  }
}

// There may have been no imports for days. Two workers can sweep together.
async function sweep(folder: string, hour: number) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (!entry.isFile() || !/^(0|[1-9]\d*)$/.test(entry.name) || Number(entry.name) > hour - 48) continue;
    await unlink(join(folder, entry.name)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
