// Canonicalises and validates the --out directory for scripts/build-site.mjs.
// Allows only paths outside the repository, or <repo>/site-dist and subfolders under it,
// judged after resolving real paths (junctions, symlinks, 8.3 short names) with fs.realpathSync.native.
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";

const EXTENDED_OR_UNC = /^(?:\\\\|\/\/)/;

function hasTrailingDotOrSpaceSegment(resolvedPath) {
  if (process.platform !== "win32") return false;
  const { root } = path.parse(resolvedPath);
  const rest = resolvedPath.slice(root.length);
  if (!rest) return false;
  return rest.split(/[\\/]+/).some((segment) => segment.length > 0 && /[. ]$/.test(segment));
}

function canonicalizePath(resolvedPath) {
  let current = resolvedPath;
  const missing = [];
  while (true) {
    try {
      const real = realpathSync.native(current);
      return missing.length === 0 ? real : path.join(real, ...missing.reverse());
    } catch (error) {
      const code = error && typeof error === "object" ? error.code : undefined;
      if (code === "ENOENT" || code === "ENOTDIR") {
        // Distinguish a genuinely missing path from a dangling symlink/junction.
        try {
          if (lstatSync(current).isSymbolicLink()) {
            const err = new Error(`Output path traverses a broken symlink or junction: ${current}`);
            err.code = "BROKEN_LINK";
            throw err;
          }
        } catch (lstatError) {
          if (lstatError && typeof lstatError === "object" && lstatError.code === "BROKEN_LINK") throw lstatError;
        }
        const parent = path.dirname(current);
        if (parent === current) {
          return missing.length === 0 ? current : path.join(current, ...missing.reverse());
        }
        missing.push(path.basename(current));
        current = parent;
        continue;
      }
      throw error;
    }
  }
}

/**
 * Checks whether `rawTarget` (resolved against `cwd`) is a safe output directory for `build:site`.
 * Returns `{ ok: true, outDir }` with the canonicalised path, or `{ ok: false, error }` with a clear reason.
 */
export function validateOutDir(repoDir, rawTarget, cwd = process.cwd()) {
  if (typeof rawTarget !== "string" || rawTarget.trim() === "") {
    return { ok: false, error: "--out must be a non-empty path." };
  }
  if (EXTENDED_OR_UNC.test(rawTarget)) {
    return { ok: false, error: "--out must be a local path; extended-length (\\\\?\\, \\\\.\\) and UNC paths are not allowed." };
  }

  const resolved = path.resolve(cwd, rawTarget);
  if (EXTENDED_OR_UNC.test(resolved)) {
    return { ok: false, error: "--out must resolve to a local path; extended-length (\\\\?\\, \\\\.\\) and UNC paths are not allowed." };
  }
  if (hasTrailingDotOrSpaceSegment(resolved)) {
    return { ok: false, error: "--out must not contain path segments ending with a dot or space on Windows." };
  }

  let repoReal;
  let outReal;
  try {
    repoReal = realpathSync.native(path.resolve(repoDir));
    outReal = canonicalizePath(resolved);
  } catch (error) {
    return { ok: false, error: `Could not resolve --out path: ${error instanceof Error ? error.message : String(error)}` };
  }

  if (EXTENDED_OR_UNC.test(outReal)) {
    return { ok: false, error: "--out must not resolve to an extended-length (\\\\?\\, \\\\.\\) or UNC path." };
  }
  if (hasTrailingDotOrSpaceSegment(outReal)) {
    return { ok: false, error: "--out must not resolve to path segments ending with a dot or space on Windows." };
  }

  const norm = (value) => (process.platform === "win32" ? value.toLowerCase() : value);
  const repoNorm = norm(repoReal);
  const outNorm = norm(outReal);
  const isOutside = (rel) => rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);

  const relFromRepo = path.relative(repoNorm, outNorm);
  const relToRepo = path.relative(outNorm, repoNorm);

  if (relFromRepo === "" || !isOutside(relToRepo)) {
    return { ok: false, error: "--out must not be the repository or one of its parents." };
  }
  if (!isOutside(relFromRepo)) {
    const inSiteDist = relFromRepo === "site-dist" || relFromRepo.startsWith(`site-dist${path.sep}`);
    if (!inSiteDist) {
      return {
        ok: false,
        error: `--out must be outside the repository or under site-dist/ (got ${rawTarget}). Derived game data must not be written into the repository tree.`,
      };
    }
  }
  return { ok: true, outDir: outReal };
}
