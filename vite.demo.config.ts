import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * The offline demo build (scripts/build-demo.mjs): the app and the virtual games only.
 * No local-data plugin, no .env files, no source maps; `__OFFLINE_DEMO__` switches the fixture source and the demo's own memo key on.
 */
export default defineConfig({
  plugins: [react()],
  envDir: false,
  define: { __OFFLINE_DEMO__: "true" },
  build: {
    sourcemap: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: 100_000_000,
    reportCompressedSize: false,
  },
});
