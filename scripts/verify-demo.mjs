// Builds (or takes) the offline demo, scans it, and opens it from the disk in a browser with the network blocked.
//
//   npm run demo:verify                                  build into a temporary folder, scan, run the browser test
//   npm run demo:verify -- --file <demo.html>            scan and test a demo that already exists
//   npm run demo:verify -- --file <demo.html> --shots <folder>   also write Korean captures of the demo there
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};

const temporary = option("file") ? null : mkdtempSync(path.join(tmpdir(), "cloud9-demo-verify-"));
const file = option("file") ? path.resolve(option("file")) : path.join(temporary, "cloud9-draft-prep-offline-demo.html");

// One command line for the shell (npx is a .cmd file on Windows), with every argument quoted.
const quote = (argument) => (/^[\w./:\-]+$/.test(argument) ? argument : JSON.stringify(argument));

function run(command, commandArgs, env = {}) {
  const line = [command, ...commandArgs].map(quote).join(" ");
  const result = spawnSync(line, { cwd: repo, stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (result.status !== 0) {
    console.error(`Failed: ${command} ${commandArgs.join(" ")}`);
    process.exitCode = result.status ?? 1;
    return false;
  }
  return true;
}

try {
  const ok =
    (option("file") || run("node", ["scripts/build-demo.mjs", file])) &&
    run("node", ["scripts/check-offline-demo.mjs", file]) &&
    run("npx", ["playwright", "test", "--project=demo"], {
      DEMO_FILE: file,
      DRAFT_PREP_DATA_DIR: "",
      ...(option("shots") ? { DEMO_SHOTS_DIR: path.resolve(option("shots")) } : {}),
    });
  if (ok) console.log(`Offline demo verified: ${file}`);
} finally {
  if (temporary) rmSync(temporary, { recursive: true, force: true });
}
