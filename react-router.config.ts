import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  // `npm run verify` builds beside this, so that a site served from here goes on undisturbed.
  buildDirectory: process.env.GOODPLAY_BUILD || "build",
  // All routes come with the first page. By default the browser asks for them with the address of every link that
  // it shows. On somebody's own pages those are the games they loved, and an address ends up in a log.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
