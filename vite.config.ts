import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { localDataPlugin } from "./server/vitePlugin.ts";

export default defineConfig(({ mode }) => {
  // DRAFT_PREP_DATA_DIR can come from the shell or from an untracked .env file.
  const env = loadEnv(mode, process.cwd(), "");
  const dataDir = process.env.DRAFT_PREP_DATA_DIR ?? env.DRAFT_PREP_DATA_DIR;
  return {
    plugins: [react(), localDataPlugin(dataDir)],
    server: { port: 5173, strictPort: false },
    preview: { port: 4173 },
    test: {
      include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts"],
      environment: "node",
    },
  };
});
