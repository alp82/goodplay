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

export default defineConfig({
  plugins: [reactRouter(), workers],
  environments: {
    // Otherwise what the planet shares with its page goes into the page's own file, and loading the planet brings all styles a second time, after those of the page.
    client: { build: { rollupOptions: { experimental: { chunkOptimization: { avoidRedundantChunkLoads: false } } } } },
    ssr: { build: { rollupOptions: { input: { index: "virtual:react-router/server-build", calculating: "app/calculating/worker.ts", ordering: "app/word-planet/ordering.ts" } } } },
  },
  server: { host: "127.0.0.1", port: 15470, strictPort: true },
});
