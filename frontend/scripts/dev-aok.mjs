import { existsSync, readFileSync } from "node:fs";
import * as util from "node:util";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Minimal KEY=value reader for Node versions without util.parseEnv (< 20.12). (CR-087)
function parseEnvFallback(source) {
  const result = {};
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    // A quoted value may be followed by a comment: KEY="value" # note
    const quoted = value.match(/^(["'`])(.*?)\1\s*(?:#.*)?$/);
    if (quoted) {
      value = quoted[2];
      if (quoted[1] === '"') value = value.replace(/\\n/g, "\n");
    } else value = value.replace(/(^|\s+)#.*$/, "");
    result[match[1]] = value;
  }
  return result;
}

// Dedicated private config leaves existing database-mode .env.local intact.
// .env.aok.local is preferred; .env.aok is accepted as well. (CR-087)
const candidates = [".env.aok.local", ".env.aok"].filter(name => existsSync(new URL(`../${name}`, import.meta.url)));
if (!candidates.length) throw new Error("Configure .env.aok.local (or .env.aok) first; see deploy/AOK.md");
const file = new URL(`../${candidates[0]}`, import.meta.url);
const privateEnv = (util.parseEnv ?? parseEnvFallback)(readFileSync(file, "utf8"));
if (!privateEnv.secret_key) throw new Error(`Configure secret_key in ${candidates[0]} first; see deploy/AOK.md`);
// Startup summary: which private file is used. No secret values. (CR-087)
console.log(`[dev:aok] env file      : ${fileURLToPath(file)}`);
for (const ignored of candidates.slice(1)) console.log(`[dev:aok] ignored       : ${ignored} (${candidates[0]} takes precedence)`);
console.log("[dev:aok] role switch   : profile menu (avatar) -> view as employee / back to own role (CR-088)");
console.log(`[dev:aok] node          : ${process.version} (env parser: ${util.parseEnv ? "built-in" : "fallback"})`);
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "localhost", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, ...privateEnv, is_aok: "true", APP_ENV: "development", DATABASE_URL: "",
    NEXT_PUBLIC_USE_MOCKS: "false", NEXT_PUBLIC_BASE_PATH: "", NEXT_PUBLIC_API_BASE_URL: "/api/v1",
    // The demo-user switcher strip stays off; API mode uses the profile-menu role switch. (CR-088)
    NEXT_PUBLIC_ROLE_SWITCHER: "false" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.once("error", () => { console.error("Unable to start local API mode"); process.exitCode = 1; });
child.once("exit", code => { process.exitCode = code ?? 1; });
