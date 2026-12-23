import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/start.tsx"),
  route("games", "routes/games.tsx"),
  route("game/:game", "routes/game.tsx"),
  route("feel", "routes/feel.tsx"),
  route("feel/suggest", "routes/feel-suggest.ts"),
  route("feel/games", "routes/feel-games.ts"),
  route("which-game", "routes/which-game.tsx"),
  route("draw", "routes/draw.ts"),
  route("for-you", "routes/for-you.tsx"),
  route("taste/:what", "routes/taste.ts"),
  route("about", "routes/about.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-up", "routes/sign-in.tsx", { id: "sign-up" }),
  route("sign-in/mail", "routes/open-mail.tsx"),
  route("sign-in/callback/:way", "routes/way-back.ts"),
  route("account", "routes/account.tsx"),
  route("account/list", "routes/account-list.ts"),
  route("account/leave", "routes/account-leave.ts"),
  route("health", "routes/health.ts"),
] satisfies RouteConfig;
