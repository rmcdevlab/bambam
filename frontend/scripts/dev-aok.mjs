import { existsSync, readFileSync } from "node:fs";
import * as util from "node:util";
import { spawn } from "node:child_process";

// Minimal KEY=value reader for Node versions without util.parseEnv (< 20.12). (CR-087)
function parseEnvFallback(source) {
  const result = {};
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    const quote = value[0];
    if ((quote === '"' || quote === "'" || quote === "`") && value.endsWith(quote) && value.length > 1) {
      value = value.slice(1, -1);
      if (quote === '"') value = value.replace(/\\n/g, "\n");
    } else value = value.replace(/\s+#.*$/, "");
    result[match[1]] = value;
  }
  return result;
}

// Dedicated private config leaves existing database-mode .env.local intact.
// .env.aok.local is preferred; .env.aok is accepted as well. (CR-087)
const file = [".env.aok.local", ".env.aok"].map(name => new URL(`../${name}`, import.meta.url)).find(url => existsSync(url));
if (!file) throw new Error("Configure .env.aok.local (or .env.aok) first; see deploy/AOK.md");
const privateEnv = (util.parseEnv ?? parseEnvFallback)(readFileSync(file, "utf8"));
if (!privateEnv.secret_key) throw new Error("Configure .env.aok.local (or .env.aok) first; see deploy/AOK.md");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "localhost", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, ...privateEnv, is_aok: "true", APP_ENV: "development", DATABASE_URL: "",
    NEXT_PUBLIC_USE_MOCKS: "false", NEXT_PUBLIC_BASE_PATH: "", NEXT_PUBLIC_API_BASE_URL: "/api/v1",
    // Off unless the private file opts in; the local switcher only changes the UI view. (CR-087)
    NEXT_PUBLIC_ROLE_SWITCHER: privateEnv.NEXT_PUBLIC_ROLE_SWITCHER === "true" ? "true" : "false" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.once("error", () => { console.error("Unable to start local API mode"); process.exitCode = 1; });
child.once("exit", code => { process.exitCode = code ?? 1; });
