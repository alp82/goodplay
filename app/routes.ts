import { index, route, type RouteConfig } from "@react-router/dev/routes";
import { LANGUAGE } from "../core/language.ts";

/** What only programs ask for has no language. The English site answers it for both. */
const forPrograms = [
  route("robots.txt", "routes/robots.ts"),
  route("sitemap.xml", "routes/sitemap.ts"),
  route("sitemaps/:file", "routes/sitemap.ts", { id: "sitemap-part" }),
  ...["mcp", "oauth/authorize", "oauth/register", "oauth/token", "oauth/answer", ".well-known/oauth-authorization-server", ".well-known/oauth-protected-resource", ".well-known/oauth-protected-resource/mcp"].map((path) => route(path, "routes/mcp.ts", { id: path })),
  route("health", "routes/health.ts"),
  route("ready", "routes/ready.ts"),
  route("pictures/:size/:file", "routes/picture.ts"),
  route("planet/covers", "routes/planet-covers.ts"),
  route("planet/words/:what/:of?", "routes/planet-words.ts"),
  route("planet/*", "routes/planet.ts"),
];

export default [
  // One file for both, or the planet would be taken down and built again on the way from one to the other.
  index("routes/feel.tsx", { id: "start" }),
  route("games", "routes/games.tsx"),
  route("games/named", "routes/games-named.ts"),
  route("games/words", "routes/games-words.ts"),
  route("games/found", "routes/games-found.ts"),
  route("top-games", "routes/charts.tsx"),
  route("computer/:what", "routes/computer.ts"),
  route("top-games/words", "routes/charts-words.ts"),
  route("game/:game", "routes/game.tsx"),
  route("feel/:first?/:second?/:third?", "routes/feel.tsx"),
  route("feel/suggest", "routes/feel-suggest.ts"),
  route("feel/games", "routes/feel-games.ts"),
  route("which-game", "routes/which-game.tsx"),
  route("draw", "routes/draw.ts"),
  route("for-you", "routes/for-you.tsx"),
  route("steam-games", "routes/steam-games.ts"),
  route("taste/:what", "routes/taste.ts"),
  route("about", "routes/about.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-up", "routes/sign-in.tsx", { id: "sign-up" }),
  route("sign-in/mail", "routes/open-mail.tsx"),
  route("sign-in/callback/:way", "routes/way-back.ts"),
  route("use-with-ai", "routes/connect.tsx", { id: "use-with-ai" }),
  route("connect", "routes/connect.tsx"),
  route("account", "routes/account.tsx"),
  route("account/list", "routes/account-list.ts"),
  route("account/leave", "routes/account-leave.ts"),
  route("privacy", "routes/privacy.tsx"),
  ...(LANGUAGE === "en" ? forPrograms : []),
  // Every other address. As a page of its own it has all that the root knows, such as whether somebody is signed in.
  route("*", "routes/nowhere.tsx"),
] satisfies RouteConfig;
