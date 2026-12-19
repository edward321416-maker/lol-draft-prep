// Scans the offline demo (scripts/build-demo.mjs) for anything that must not be in it.
//
//   npm run demo:check -- <demo .html file>
//
// Prints one PASS or FAIL line per check and exits with 1 if any check fails. The scan is of the file itself:
// no source maps, nothing loaded from outside, no absolute web address except the XML names and error-help text that
// libraries only print, no network API, no local path, no local setting, no secret-looking text, no provider data.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run demo:check -- <demo .html file>");
  process.exit(1);
}
const html = readFileSync(path.resolve(file), "utf8");
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok, detail });
const around = (text, index, width = 50) => text.slice(Math.max(0, index - width), index + width).replace(/\s+/g, " ");

// 1. Self-contained page. The page shell is the HTML without the bodies of the inline script and style: libraries
// inside the script mention "<script", "preload" or ".map" in their own code, which says nothing about the page.
// The built script escapes "</script", so the first closing tag after an opening one really ends that script.
const shell = html
  .replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g, "$1</script>")
  .replace(/<style>[\s\S]*?<\/style>/g, "<style></style>");
const style = (html.match(/<style>[\s\S]*?<\/style>/g) ?? []).join("\n");
const tags = [...shell.matchAll(/<(script|link|img|iframe|frame|embed|object|source|video|audio|base|form)\b[^>]*>/gi)];
const outside = tags.filter(([tag]) => /\b(?:src|href|action|data)\s*=\s*"(?!data:|#)/i.test(tag));
check("no tag loads a file or page from outside (script, link, img, iframe, base, form …)", outside.length === 0, outside.map(([t]) => t.slice(0, 80)).join(" | "));
check("exactly one script in the page, inline and of type module", (shell.match(/<script\b/g) ?? []).length === 1 && /<script type="module">/.test(html));
check("no source map reference", !/sourceMappingURL|\.(?:js|css)\.map\b/.test(html));
check("no CSS import or url() outside data:", !/@import|url\(\s*["']?(?!data:|#)/i.test(`${style}${shell}`));
check("no service worker, manifest or preload hint in the page", !/navigator\.serviceWorker/.test(html) && !/rel="(?:manifest|preload|prefetch|modulepreload|preconnect|dns-prefetch)"/i.test(shell));

// 2. Web addresses: only names that libraries print or use as XML namespaces; none of them is requested.
const urls = [...new Set(html.match(/\b(?:https?|wss?|ftp):\/\/[^\s"'`)<>\\]+/g) ?? [])];
const allowedUrl = [/^http:\/\/www\.w3\.org\//, /^https:\/\/react\.dev\/(?:errors|link)\b/];
const unexpected = urls.filter((url) => !allowedUrl.some((pattern) => pattern.test(url)));
check("every absolute address is an XML namespace or React's error-help text", unexpected.length === 0, unexpected.join(" "));

// 3. No way to reach the network.
for (const [name, pattern] of [
  ["fetch", /\bfetch\s*\(/],
  ["XMLHttpRequest", /XMLHttpRequest/],
  ["WebSocket", /WebSocket/],
  ["EventSource", /EventSource/],
  ["sendBeacon", /sendBeacon/],
  ["importScripts / Worker", /importScripts|new Worker\(/],
]) {
  const hit = html.match(pattern);
  check(`no ${name}`, !hit, hit ? around(html, hit.index) : "");
}
check("no endpoint of the local data server", !/\/api\/(?:games|source)/.test(html));

// 4. No local paths, settings or secrets.
const forbidden = [
  ["local data folder names", /lol-derived|app-data|DRAFT_PREP_DATA_DIR|local-data|\/derived\//i],
  ["Windows or user paths", /\b[A-Za-z]:[\\/](?!\/)|\\Users\\|\/Users\/|\/home\/[a-z]|node_modules/i],
  ["localhost or loopback", /localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/i],
  ["environment files", /\.env\b|process\.env/i],
  ["credentials", /api[_-]?key|x-api-key|bearer\s|authorization:|client[_-]?secret|passwd|-----BEGIN [A-Z ]*PRIVATE KEY-----/i],
  ["well-known key formats", /\bAKIA[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{30,}\b|\bsk-[A-Za-z0-9_-]{20,}\b|\bxox[bap]-[A-Za-z0-9-]{10,}/],
  ["provider data markers", /provider["']?\s*:\s*["']grid["']|"provider":"grid"|GRID_|grid-api|grid\.gg/i],
];
for (const [name, pattern] of forbidden) {
  const hit = html.match(pattern);
  check(`no ${name}`, !hit, hit ? around(html, hit.index) : "");
}
// "password" and "secret" are checked apart: React itself knows the input type "password".
const sensitive = [...html.matchAll(/secret|password/gi)].filter((hit) => !/datetime-local|email|autoComplete|\.type\s*===/i.test(around(html, hit.index, 120)));
check("no secret or password text outside React's input handling", sensitive.length === 0, sensitive.map((hit) => around(html, hit.index)).join(" | "));

// 5. What the file is: the app with the virtual games.
check("holds the virtual games", /virtual/.test(html) && /Harbor Hawks/.test(html));
check("uses the demo's own memo key", html.includes("cloud9-draft-prep.demo.memos.v1"));
check("does not write under the app's usual memo key", !html.includes("cloud9-draft-prep.memos.v1"));
check(
  "carries the warning that blocked browser storage loses memos on reload, in English and Korean",
  html.includes("disappear when you reload or close the page") && html.includes("새로고침하거나 창을 닫으면"),
);
const inlineImages = (html.match(/data:image\/png;base64,/g) ?? []).length;
check("holds the champion portraits and the map as inline images (no image is loaded from a path)", inlineImages >= 174 && !/["'`(]\/?assets\/[\w.-]+\.(?:png|jpe?g|webp|svg)/.test(html), `${inlineImages} inline images`);
// Only id, key and the two names are taken from the Data Dragon champion lists; their blurbs, titles, resource names and stats stay out.
check(
  "holds none of the Data Dragon champion lists' text (blurbs, titles, resource names, stats)",
  !/standAloneComplex|attackdamageperlevel|hpperlevel|mpregen|Once honored defenders of Shurima|the Darkin Blade|다르킨의 검|Blood Well|피의 샘/.test(html),
);
check("names the image source and the rights holder, in English and Korean", /Data Dragon/.test(html) && html.includes("the rights belong to Riot Games") && html.includes("권리는 Riot Games에 있어요"));
check("carries the Riot Games notice", /isn't endorsed by Riot Games/.test(html));
check(
  "carries the Riot Games Legal Jibber Jabber notice",
  html.includes('was created under Riot Games\' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.'),
);
check(
  "ships the project code MIT license",
  html.includes("MIT License") &&
    html.includes("Copyright (c) 2026 Cloud9 Draft Prep contributors") &&
    html.includes("Permission is hereby granted, free of charge"),
);
check(
  "ships third-party MIT notices for react, react-dom and scheduler",
  html.includes("=== react ") &&
    html.includes("=== react-dom ") &&
    html.includes("=== scheduler ") &&
    html.includes("Meta Platforms, Inc."),
);
check(
  "keeps the Riot Games rights notice separate from the code MIT license",
  html.includes("RIOT GAMES ASSET RIGHTS AND LEGAL NOTICE (SEPARATE FROM CODE MIT LICENSE)") &&
    html.includes("NOT covered by the MIT license"),
);

const bytes = statSync(path.resolve(file)).size;
const sha = createHash("sha256").update(readFileSync(path.resolve(file))).digest("hex");
for (const { name, ok, detail } of results) console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : `  ← ${detail}`}`);
console.log(`File ${path.resolve(file)}`);
console.log(`Size ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB), sha256 ${sha}`);
const failed = results.filter((result) => !result.ok).length;
console.log(`${results.length - failed} of ${results.length} checks passed`);
process.exit(failed === 0 ? 0 : 1);
