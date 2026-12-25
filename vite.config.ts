import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, type Plugin } from "vite";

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
 * others.
 */
const SHARED = [
  { name: "later", test: /vite\/preload-helper/ },
  { name: "groups", test: /\/app\/word-planet\/(?:groups|spoilers)\.ts$/ },
  { name: "base", test: /\/(?:core\/catalog\/query|core\/pictures\/address|app\/(?:policy|feel\/path|wall\/(?:motion|regrow)|components\/(?:anew|arriving|empty-spot|taste\/(?:say|layer))))\.tsx?$/ },
  { name: "air", test: /\/app\/planet\/(?:can-fly|lost|comes-back|spot)\.tsx?$/ },
  { name: "ways", test: /\/app\/(?:charts\/(?:address|ways)|planet\/(?:newest|motion)|crossing\/(?:left|flock|planet|picture)|components\/line\/ask)\.ts$/ },
  { name: "press", test: /\/app\/components\/feel\/(?:press|closing)\.ts$/ },
  { name: "spots", test: /\/app\/components\/(?:found-count|feel\/veil)\.tsx$/ },
];

export default defineConfig({
  plugins: [reactRouter(), workers],
  environments: {
    client: { build: { rollupOptions: { output: { codeSplitting: { groups: SHARED } } } } },
    ssr: { build: { rollupOptions: { input: { index: "virtual:react-router/server-build", calculating: "app/calculating/worker.ts", ordering: "app/word-planet/ordering.ts" } } } },
  },
  server: { host: "127.0.0.1", port: 15470, strictPort: true },
});
