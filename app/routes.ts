import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/start.tsx"),
  route("games", "routes/games.tsx"),
  route("game/:game", "routes/game.tsx"),
  route("feel", "routes/feel.tsx"),
  route("feel/suggest", "routes/feel-suggest.ts"),
  route("about", "routes/about.tsx"),
] satisfies RouteConfig;
