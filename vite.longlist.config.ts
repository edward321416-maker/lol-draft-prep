import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// Test only: the app with one virtual game given a long list of scenes (e2e/fixtures/long-games.ts), served on its own port for
// e2e/long-list.spec.ts. It is not part of the app or of its build, and it reads no data folder.
const replacement = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "e2e/fixtures/long-games.ts");

function longGames(): Plugin {
  return {
    name: "long-games",
    enforce: "pre",
    resolveId(source, importer) {
      // The replacement itself reads the real virtual games; everything else that asks for them gets the replacement.
      if (!importer || path.resolve(importer) === replacement) return null;
      return /\/fixtures\/games(\.ts)?$/.test(source) ? replacement : null;
    },
  };
}

export default defineConfig({ plugins: [longGames(), react()] });
