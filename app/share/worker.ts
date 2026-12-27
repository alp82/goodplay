import { setPriority } from "node:os";
import sharp from "sharp";
import { depth } from "./depth.ts";
import type { Spoken } from "./subject.ts";

// A separate process so libvips and its file reads never take a thread from a page.
sharp.concurrency(1);
sharp.cache(false);
try {
  setPriority(10);
} catch {
  // Some hosts don't allow changing priorities.
}
process.on("disconnect", () => process.exit());
process.on("message", async (subject: Spoken) => {
  try {
    process.send?.(await depth(subject));
  } catch {
    process.send?.(null);
  }
});
