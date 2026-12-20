export type OutDirResult = { ok: true; outDir: string } | { ok: false; error: string };

export function validateOutDir(repoDir: string, rawTarget: string, cwd?: string): OutDirResult;
