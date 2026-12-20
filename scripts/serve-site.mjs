// Serves a built site folder under its base path, the way a static host such as GitHub Pages does for a project site.
//
//   npm run serve:site -- [<site folder, default site-dist>] [--port 4190] [--base /lol-draft-prep/]
//
// Open http://127.0.0.1:<port><base>. Anything requested outside the base answers 404 and is counted (GET /__stats), so a
// root-absolute URL in the app shows up instead of working by accident. The server only listens on 127.0.0.1.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const usage = "Usage: npm run serve:site -- [<site folder, default site-dist>] [--port 4190] [--base /lol-draft-prep/]";

function fail(message) {
  console.error(`${message}\n${usage}`);
  process.exit(1);
}

let folder;
let port;
let base;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--port" || arg === "--base") {
    const value = args[index + 1];
    if (!value || value.startsWith("-")) fail(`${arg} needs a value.`);
    index += 1;
    if (arg === "--port") {
      const number = Number(value);
      if (!Number.isInteger(number) || number < 1 || number > 65535) fail(`--port must be a port number, got ${value}.`);
      port ??= number;
    } else {
      if (!/^\/([\w.-]+\/)*$/.test(value)) fail(`--base must start and end with "/", got ${value}.`);
      base ??= value;
    }
  } else if (arg.startsWith("-")) {
    fail(`Unknown argument ${arg}.${arg.includes("=") ? " Put the value in the next argument." : ""}`);
  } else if (folder !== undefined) {
    fail(`Unexpected site folder ${arg}; only one site folder is allowed.`);
  } else {
    folder = arg;
  }
}
const root = path.resolve(folder ?? path.join(repo, "site-dist"));
port ??= 4190;
base ??= "/lol-draft-prep/";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};
let outside = 0;

createServer(async (req, res) => {
  let url;
  try {
    url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  } catch {
    res.statusCode = 400;
    return res.end("bad request");
  }
  if (url === "/__stats") {
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify({ outsideBaseRequests: outside }));
  }
  if (!url.startsWith(base)) {
    outside += 1;
    console.error(`outside the base path: ${url}`);
    res.statusCode = 404;
    return res.end("not found");
  }
  let relative = url.slice(base.length);
  if (relative === "" || relative.endsWith("/")) relative += "index.html";
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.statusCode = 403;
    return res.end("forbidden");
  }
  try {
    if (!(await stat(file)).isFile()) throw new Error("not a file");
    const body = await readFile(file);
    res.setHeader("content-type", types[path.extname(file).toLowerCase()] ?? "application/octet-stream");
    res.setHeader("content-length", body.length);
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end("not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`serving ${root} at http://127.0.0.1:${port}${base}`));
