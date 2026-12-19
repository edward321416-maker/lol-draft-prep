// Builds the offline demo: ONE self-contained HTML file with the app and the virtual games inside.
//
//   npm run demo:build -- <output .html file> [--force] [--map-only]
//
// The file opens straight from the disk (file://) in a browser: no server, no install, no network.
// The build uses vite.demo.config.ts (no local-data plugin, no .env files, no source maps), writes into a temporary
// folder, inlines the script and the stylesheet into the page, and refuses to overwrite a file unless --force is given.
// Run `npm run demo:check -- <file>` afterwards to scan the result (scripts/check-offline-demo.mjs).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { standaloneHtmlNoticeComments } from "./notices.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const force = args.includes("--force");
const target = args.find((arg) => !arg.startsWith("--"));

if (!target || !target.toLowerCase().endsWith(".html")) {
  console.error("Usage: npm run demo:build -- <output .html file> [--force] [--map-only]");
  process.exit(1);
}
const out = path.resolve(target);
if (existsSync(out) && !force) {
  console.error(`${out} already exists. Pass --force to replace it, or choose a new path.`);
  process.exit(1);
}

// Vite reads NODE_ENV when it is loaded; without this a build started from a script can bundle React's development code.
process.env.NODE_ENV = "production";
const { build } = await import("vite");
const outDir = mkdtempSync(path.join(tmpdir(), "draft-prep-demo-"));
try {
  await build({
    root: repo,
    configFile: path.join(repo, "vite.demo.config.ts"),
    mode: "production",
    define: { __MAP_ONLY__: JSON.stringify(args.includes("--map-only")) },
    logLevel: "warn",
    build: { outDir, emptyOutDir: true },
  });

  let html = readFileSync(path.join(outDir, "index.html"), "utf8");
  const read = (reference) => readFileSync(path.join(outDir, reference.replace(/^\.?\//, "")), "utf8");

  // Characters that would end an inline script or open an HTML comment inside it, written as escapes. This build is an
  // ES module, so these sequences can only be inside string, template or regular-expression literals, where \x3C is the same character.
  const safeInScript = (code) => code.replaceAll("</script", "\\x3C/script").replaceAll("<!--", "\\x3C!--");

  html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => `<style>\n${read(href)}\n</style>`);
  const scripts = [];
  html = html.replace(/<script\b[^>]*type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
    scripts.push(safeInScript(read(src)));
    return "";
  });
  if (scripts.length !== 1) throw new Error(`Expected one module script, found ${scripts.length}`);
  // Inline module scripts are deferred like external ones, so the page is parsed before the app starts.
  // A function, not a string: minified code is full of "$&" and "$'", which String.replace expands in a replacement string.
  const inline = `<script type="module">\n${scripts[0]}\n</script>\n`;
  html = html.replace("</body>", () => `${inline}</body>`);
  if (!html.includes(inline)) throw new Error("The inlined script is not the built script");
  html = html.replace("<title>Cloud9 Draft Prep · Lane scouting</title>", () => "<title>Cloud9 Draft Prep · Offline demo</title>");
  const notices = standaloneHtmlNoticeComments(repo);
  if (!html.includes("</html>")) throw new Error("Expected closing </html> tag");
  html = html.replace("</html>", () => `${notices}\n</html>`);
  if (/<(?:script|link|img)\b[^>]*\b(?:src|href)="(?!data:)/.test(html.replace(/<a\b[^>]*>/g, ""))) {
    throw new Error("The page still points at an outside file");
  }

  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, html);
  const bytes = statSync(out).size;
  const sha = createHash("sha256").update(readFileSync(out)).digest("hex");
  console.log(`Wrote ${out}`);
  console.log(`Size ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB), sha256 ${sha}`);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
