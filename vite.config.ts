import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { loadNotices } from "./scripts/notices.mjs";
import { localDataPlugin } from "./server/vitePlugin.ts";

const repoDir = path.dirname(fileURLToPath(import.meta.url));

function shipNoticesPlugin(): Plugin {
  return {
    name: "ship-notices",
    apply: "build",
    generateBundle() {
      const notices = loadNotices(repoDir, { includeVitePreload: true });
      this.emitFile({ type: "asset", fileName: "LICENSE", source: `${notices.projectLicense}\n` });
      this.emitFile({ type: "asset", fileName: "THIRD-PARTY-NOTICES.txt", source: `${notices.thirdPartyNotices}\n` });
      this.emitFile({ type: "asset", fileName: "RIOT-NOTICE.txt", source: `${notices.riotNotice}\n` });
    },
  };
}

export default defineConfig(({ mode }) => {
  // DRAFT_PREP_DATA_DIR can come from the shell or from an untracked .env file.
  const env = loadEnv(mode, process.cwd(), "");
  const dataDir = process.env.DRAFT_PREP_DATA_DIR ?? env.DRAFT_PREP_DATA_DIR;
  return {
    plugins: [react(), localDataPlugin(dataDir), shipNoticesPlugin()],
    server: { port: 5173, strictPort: false },
    preview: { port: 4173 },
    test: {
      include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts"],
      environment: "node",
    },
  };
});
