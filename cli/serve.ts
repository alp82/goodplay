import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync("build/server/index.js")) {
  console.error("There is no build yet. Make one with: npm run build");
  process.exit(1);
}
// Only this machine can reach the app, like the development server.
const server = spawn(process.execPath, ["app/serve.ts"], {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production", HOST: process.env.HOST ?? "127.0.0.1", PORT: process.env.PORT ?? "15470" },
});
// The server stops listening at once, but its database connections would keep it running for good.
const FINISH_WITHIN = 1_000;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.kill(signal);
    setTimeout(() => server.kill("SIGKILL"), FINISH_WITHIN);
  });
}
server.on("exit", (code) => process.exit(code ?? 0));
