import { createReadStream } from "node:fs";
import { link, mkdir, open, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

/** What a backup is of, so that nobody restores one kind as another. */
export interface BackupKind {
  kind: string;
  format: number;
}

/**
 * Writes one JSON value per line to a compressed file. The file appears under
 * its name only once it is complete, and an existing one is never replaced.
 */
export async function writeLines(path: string, { kind, format }: BackupKind, lines: AsyncIterable<object>, { now = new Date(), mode = 0o644 } = {}): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const unfinished = `${path}.${process.pid}.unfinished`;
  const file = await open(unfinished, "wx", mode);
  const all = async function* () {
    let written = 1;
    yield `${JSON.stringify({ is: kind, format, written: now.toISOString() })}\n`;
    for await (const line of lines) {
      written += 1;
      yield `${JSON.stringify(line)}\n`;
    }
    yield `${JSON.stringify({ is: "end", lines: written })}\n`;
  };
  try {
    await pipeline(Readable.from(all()), createGzip(), file.createWriteStream({ flush: true }));
    await link(unfinished, path).catch((error: NodeJS.ErrnoException) => {
      throw error.code === "EEXIST" ? new Error(`${path} exists already. Choose another name, so that no backup gets lost.`) : error;
    });
  } finally {
    await file.close();
    await rm(unfinished, { force: true });
  }
}

/** Reads a backup line by line and fails when it isn't one, or isn't whole. Whoever reads has to keep nothing of it until the end was there. */
export async function* readLines<Line extends { is: string }>(path: string, { kind, format }: BackupKind): AsyncGenerator<Line> {
  let read = 0;
  let whole = false;
  try {
    for await (const text of readTextLines(path)) {
      let line: { is: string; format?: number; lines?: number };
      try {
        line = JSON.parse(text);
      } catch {
        // A parser error can quote an address or an opinion, even in its cause.
        throw new Error(`${kind}, line ${read + 1} is not valid JSON`);
      }
      if (whole || typeof line?.is !== "string") throw new Error(`${kind}, unexpected line ${read + 1}`);
      if (read === 0 && (line.is !== kind || line.format !== format)) throw new Error("it begins with something else");
      if (line.is === "end") whole = line.lines === read;
      else if (read > 0) yield line as unknown as Line;
      read += 1;
    }
    if (!whole) throw new Error("its end is missing");
  } catch (error) {
    throw new Error(`${path} can't be used as a backup: ${(error as Error).message}. Nothing was changed.`, { cause: error });
  }
}

async function* readTextLines(path: string): AsyncGenerator<string> {
  const source = createReadStream(path);
  const text = source.pipe(createGunzip()).setEncoding("utf8");
  source.on("error", (error) => text.destroy(error));
  let rest = "";
  for await (const chunk of text) {
    const lines = (rest + String(chunk)).split("\n");
    rest = lines.pop()!;
    yield* lines;
  }
  if (rest) yield rest;
}
