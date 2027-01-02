import { relative } from "node:path";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, normalizePath, type Plugin } from "vite";
import { oneLanguage } from "./app/texts/cut.ts";
import { LANGUAGE } from "./core/language.ts";

/** The workers that calculate are a program of their own beside the server. */
const workers: Plugin = {
  name: "workers",
  // React Router calls every program of the server the same. This comes after it, and tells them apart.
  config: () => ({ environments: { ssr: { build: { rollupOptions: { output: { entryFileNames: "[name].js" } } } } } }),
  // They run beside Vite, so nothing else tells them that their code has changed.
  configureServer: ({ watcher }) => void watcher.on("change", (file) => {
    if (file.endsWith(".ts")) (globalThis as { goodplayCrew?: { renew(): void } }).goodplayCrew?.renew();
  }),
};

/**
 * What both a page and a part that comes later need, such as a planet or the
 * list for whoever has none. In files of their own, or they go into one that has
 * styles beside it, and with that part those come a second time and win over all
 * others. "base" is what every page loads: as one file it weighs less than as
 * many small ones.
 */
const SHARED = [
  { name: "base", test: /preload-helper|\/(?:core\/(?:language|catalog\/query|pictures\/address|sources)|app\/(?:policy|insight|own-steps|back\/(?:pages|lying|from)|feel\/path|charts\/address|account\/(?:keep|sync)|wall\/(?:motion|regrow)|components\/(?:anew|arriving|page-head|empty-spot|languages|late|made-up|end-links|search-form|side|feel\/press|taste\/(?:say|layer))|texts\/(?:step|orders|frame)))\.tsx?$/ },
  { name: "groups", test: /\/app\/(?:word-planet\/(?:groups|spoilers)\.ts|texts\/areas\.ts|components\/feel\/area\.tsx)$/ },
  { name: "account-fields", test: /\/app\/(?:account\/(?:words|last-way)|texts\/fields|components\/account\/field)\.tsx?$/ },
  { name: "own-lists", test: /\/app\/taste\/(?:ask|own-lists)\.ts$/ },
  { name: "air", test: /\/app\/(?:planet\/(?:can-fly|lost|comes-back|spot|ghost)|texts\/planet)\.tsx?$/ },
  { name: "ways", test: /\/app\/(?:planet\/(?:newest|motion)|components\/line\/ask|computer\/(?:lazy|store)|texts\/computer)\.tsx?$/ },
  { name: "logos", test: /\/app\/components\/(?:steam-icon|account\/logos)\.tsx$/ },
  { name: "closing", test: /\/app\/components\/feel\/closing\.ts$/ },
  { name: "game-link", test: /\/app\/(?:back\/game-link\.tsx|components\/score\.tsx|components\/feel\/use-answer\.ts|planet\/bring\.ts|wall\/opening\.ts)$/ },
  { name: "spots", test: /\/app\/components\/(?:found-count|feel\/veil)\.tsx$|\/app\/texts\/(?:line|lists|spoilers)\.ts$/ },
  { name: "charts", test: /\/app\/(?:charts\/picture-of\.ts|components\/pages\.tsx)$/ },
];

// Only generated folders at the project root (see .gitignore). React Router
// also uses these watch settings for its Vite child compiler.
const GENERATED = new Set(["pictures", "planet", "shared", "build", "builds", "backups", "online", ".react-router", ".accounts", ".steam-calls"]);
const ignoresGenerated = (file: string): boolean => GENERATED.has(normalizePath(relative(import.meta.dirname, file)).split("/", 1)[0] ?? "");

const release = (process.env.SOURCE_COMMIT ?? process.env.GOODPLAY_RELEASE ?? "").slice(0, 7);

export default defineConfig({
  define: { GOODPLAY_RELEASE: JSON.stringify(release) },
  plugins: [oneLanguage(LANGUAGE), reactRouter(), workers],
  environments: {
    client: { build: { sourcemap: "hidden", rollupOptions: { output: { codeSplitting: { groups: SHARED } } } } },
    ssr: { build: { sourcemap: "hidden", rollupOptions: { input: { index: "virtual:react-router/server-build", calculating: "app/calculating/worker.ts", ordering: "app/word-planet/ordering.ts", drawing: "app/share/worker.ts" } } } },
  },
  server: { host: "127.0.0.1", port: 15470, strictPort: true, watch: { ignored: ignoresGenerated } },
});
