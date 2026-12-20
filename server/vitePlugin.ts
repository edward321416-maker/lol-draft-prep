import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin } from "vite";
import { describeCoverage } from "../src/data/coverage.ts";
import { inferProvider } from "../src/data/provider.ts";
import { loadLocalGames } from "./localData.ts";

/**
 * Serves derived game records from the folder named by DRAFT_PREP_DATA_DIR.
 *   GET /api/source  ->  { kind: "fixture" } or { kind: "local", games, skipped, coverage, provider }
 *   GET /api/games   ->  { games: GameRecord[] }   (404 when the variable is unset)
 * The folder is read on every request, so a re-exported file shows up after a reload.
 */
export function localDataPlugin(dataDir: string | undefined): Plugin {
  const dir = dataDir?.trim() ? path.resolve(dataDir.trim()) : undefined;

  function send(res: ServerResponse, status: number, body: unknown): void {
    res.statusCode = status;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify(body));
  }

  async function handle(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> {
    const url = req.url?.split("?")[0];
    if (url !== "/api/source" && url !== "/api/games") return next();
    if (!dir) {
      if (url === "/api/source") return send(res, 200, { kind: "fixture" });
      return send(res, 404, { error: "DRAFT_PREP_DATA_DIR is not set" });
    }
    try {
      const result = await loadLocalGames(dir);
      for (const problem of result.problems) console.warn(`[draft-prep] ${problem}`);
      if (url === "/api/source") {
        return send(res, 200, { kind: "local", games: result.games.length, skipped: result.skipped, coverage: describeCoverage(result.games), provider: inferProvider(result.games) });
      }
      return send(res, 200, { games: result.games, skipped: result.skipped });
    } catch (error) {
      return send(res, 500, { error: error instanceof Error ? error.message : "Could not read the data folder" });
    }
  }

  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    void handle(req, res, next);
  };

  return {
    name: "draft-prep-local-data",
    configureServer(server) {
      if (dir) server.config.logger.info(`  Local derived data: ${dir}`);
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
