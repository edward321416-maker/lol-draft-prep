// Collects the existing legal notices shipped with built artifacts (dist/ and the offline standalone HTML).
// Keeps the code MIT license and third-party MIT runtime notices separate from the Riot Games asset rights notice.
import { readFileSync } from "node:fs";
import path from "node:path";

export const RUNTIME_PACKAGES = ["react", "react-dom", "scheduler"];

function extractExportedString(filePath, constantName) {
  const source = readFileSync(filePath, "utf8");
  const pattern = new RegExp(`export\\s+const\\s+${constantName}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")\\s*;`);
  const match = source.match(pattern);
  if (!match) throw new Error(`Could not extract ${constantName} from ${filePath}`);
  return JSON.parse(match[1]);
}

function extractViteCoreMitLicense(repoDir) {
  const viteDir = path.join(repoDir, "node_modules", "vite");
  const meta = JSON.parse(readFileSync(path.join(viteDir, "package.json"), "utf8"));
  const raw = readFileSync(path.join(viteDir, "LICENSE.md"), "utf8");
  const start = raw.indexOf("MIT License");
  const end = raw.indexOf("# Licenses of bundled dependencies");
  if (start < 0 || end <= start) {
    throw new Error("Could not extract Vite core MIT license from node_modules/vite/LICENSE.md");
  }
  const licenseText = raw.slice(start, end).trim();
  return {
    name: meta.name ?? "vite",
    version: meta.version ?? "unknown",
    license: meta.license ?? "MIT",
    note: "modulepreload polyfill",
    licenseText,
  };
}

function assertHtmlCommentSafe(label, text) {
  if (text.includes("-->") || text.includes("--")) {
    throw new Error(`${label} contains "--", which is not allowed inside an HTML comment`);
  }
}

/**
 * What the Riot notice says about the games. By default the games are the repository's virtual fixtures. A build that
 * ships real data (`npm run build:site`) passes `dataSource: { kind: "grid", coverage }` and says where the games come from instead.
 */
function dataSourceLines(dataSource) {
  if (dataSource?.kind === "grid") {
    const coverage = typeof dataSource.coverage === "string" ? dataSource.coverage.trim() : "";
    return [
      "They are shown only to identify champions and the map.",
      `The teams, games and positions in this build come from GRID esports data provided to Cloud9 x JetBrains hackathon participants.${coverage ? ` Coverage: ${coverage}.` : ""} The raw GRID files are not published.`,
    ];
  }
  return ["They are shown only to identify champions and the map with virtual games."];
}

export function loadNotices(repoDir, { includeVitePreload = false, dataSource } = {}) {
  const projectLicense = readFileSync(path.join(repoDir, "LICENSE"), "utf8").trim();
  const ddragonVersion = extractExportedString(path.join(repoDir, "src", "champions", "catalog.ts"), "DDRAGON_VERSION");
  const legalFile = path.join(repoDir, "src", "legal.ts");
  const riotDisclaimer = extractExportedString(legalFile, "RIOT_NOTICE");
  const riotLegalJibberJabber = extractExportedString(legalFile, "RIOT_LEGAL_JIBBER_JABBER");

  const packageEntries = RUNTIME_PACKAGES.map((pkg) => {
    const pkgDir = path.join(repoDir, "node_modules", pkg);
    const meta = JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8"));
    const licenseText = readFileSync(path.join(pkgDir, "LICENSE"), "utf8").trim();
    return {
      name: meta.name ?? pkg,
      version: meta.version ?? "unknown",
      license: meta.license ?? "MIT",
      note: null,
      licenseText,
    };
  });

  if (includeVitePreload) {
    packageEntries.push(extractViteCoreMitLicense(repoDir));
  }

  const thirdPartyBlocks = packageEntries.map(
    (entry) =>
      `=== ${entry.name} ${entry.version} (${entry.license}${entry.note ? `, ${entry.note}` : ""}) ===\n\n${entry.licenseText}`,
  );
  const thirdPartyNotices = [
    "Third-party runtime code notices (MIT)",
    "",
    "The bundled application includes the following third-party JavaScript packages under their own licenses:",
    "",
    ...thirdPartyBlocks.flatMap((block, index) => (index === 0 ? [block] : ["", block])),
  ].join("\n");

  const riotNotice = [
    "Riot Games Data Dragon asset rights notice (separate from the code MIT license)",
    "",
    `Champion portraits, champion names, and the Summoner's Rift minimap come from Riot Games Data Dragon ${ddragonVersion}.`,
    "The rights to these assets belong to Riot Games; they are NOT covered by the MIT license of this project's code.",
    ...dataSourceLines(dataSource),
    "",
    riotDisclaimer,
    "",
    riotLegalJibberJabber,
  ].join("\n");

  return {
    projectLicense,
    thirdPartyNotices,
    riotNotice,
    riotDisclaimer,
    riotLegalJibberJabber,
    ddragonVersion,
    packages: packageEntries.map(({ name, version, license }) => ({ name, version, license })),
  };
}

export function standaloneHtmlNoticeComments(repoDir) {
  const notices = loadNotices(repoDir, { includeVitePreload: false });
  const codeBlock = [
    "CODE LICENSE (MIT) AND THIRD-PARTY RUNTIME CODE NOTICES",
    "Applies to the application code and bundled runtime libraries only; does not cover Riot Games assets.",
    "",
    "=== Cloud9 Draft Prep (code) ===",
    "",
    notices.projectLicense,
    "",
    notices.thirdPartyNotices,
  ].join("\n");

  const riotBlock = [
    "RIOT GAMES ASSET RIGHTS AND LEGAL NOTICE (SEPARATE FROM CODE MIT LICENSE)",
    "",
    notices.riotNotice,
  ].join("\n");

  assertHtmlCommentSafe("code license notice", codeBlock);
  assertHtmlCommentSafe("Riot notice", riotBlock);

  return `<!--\n${codeBlock}\n-->\n<!--\n${riotBlock}\n-->`;
}
