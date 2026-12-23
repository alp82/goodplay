import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/start.tsx"),
  route("games", "routes/games.tsx"),
  route("game/:game", "routes/game.tsx"),
  route("feel", "routes/feel.tsx"),
  route("feel/suggest", "routes/feel-suggest.ts"),
  route("feel/games", "routes/feel-games.ts"),
  route("draw", "routes/draw.tsx"),
  route("for-you", "routes/for-you.tsx"),
  route("taste/:what", "routes/taste.ts"),
  route("about", "routes/about.tsx"),
  route("health", "routes/health.ts"),
] satisfies RouteConfig;
