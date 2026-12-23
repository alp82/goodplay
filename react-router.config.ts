import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  // All routes come with the first page. By default the browser asks for them with the address of every link that
  // it shows. On somebody's own pages those are the games they loved, and an address ends up in a log.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
