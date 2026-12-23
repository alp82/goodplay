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
// It answers who has asked and sends the mails that wait. A mail service that doesn't answer can't keep it running.
const FINISH_WITHIN = 5_000;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.kill(signal);
    setTimeout(() => server.kill("SIGKILL"), FINISH_WITHIN);
  });
}
server.on("exit", (code) => process.exit(code ?? 0));
