import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, type Plugin } from "vite";

/** Workers run beside Vite, so nothing else tells them that their code has changed. */
const freshWorkers: Plugin = {
  name: "fresh-workers",
  configureServer: ({ watcher }) => void watcher.on("change", (file) => {
    if (file.endsWith(".ts")) (globalThis as { goodplayCrew?: { renew(): void } }).goodplayCrew?.renew();
  }),
};

export default defineConfig({
  plugins: [reactRouter(), freshWorkers],
  environments: {
    ssr: {
      build: {
        rollupOptions: {
          // The workers get a file of their own beside the server.
          input: { index: "virtual:react-router/server-build", calculating: "app/calculating/worker.ts" },
          output: { entryFileNames: "[name].js" },
        },
      },
    },
  },
  server: { host: "127.0.0.1", port: 15470, strictPort: true },
});
