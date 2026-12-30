import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import config from "../vite.config.ts";

const ignored = config.server?.watch?.ignored;
if (typeof ignored !== "function") throw new Error("Expected a path filter in Vite’s watch settings");

describe("Vite development watcher", () => {
  it.each(["pictures", "planet", "shared", "build", "builds", "backups", "online", ".react-router", ".accounts", ".steam-calls"])(
    "skips the generated folder %s at the project root",
    (folder) => {
      expect(ignored(resolve(folder))).toBe(true);
      expect(ignored(resolve(folder, "nested", "file"))).toBe(true);
    },
  );

  it.each(["app/root.tsx", "app/planet", "core/pictures", "docs/pictures", "docs/pictures/first.svg", ".env", "react-router.config.ts"])(
    "keeps watching %s",
    (file) => expect(ignored(resolve(file))).toBe(false),
  );
});
