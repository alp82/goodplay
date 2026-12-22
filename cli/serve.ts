import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync("build/server/index.js")) {
  console.error("There is no build yet. Make one with: npm run build");
  process.exit(1);
}
// Only this machine can reach the app, like the development server.
const server = spawn("react-router-serve", ["build/server/index.js"], {
  stdio: "inherit",
  env: { ...process.env, HOST: process.env.HOST ?? "127.0.0.1", PORT: process.env.PORT ?? "15470" },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
