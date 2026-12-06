import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
const run = spawnSync(process.execPath, [cli, "test", "--grep", "@gate"], {
  stdio: "inherit", env: { ...process.env, GAP_GATE: "1" },
});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
