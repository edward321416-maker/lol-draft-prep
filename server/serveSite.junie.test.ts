// Tests authored by Junie.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = path.join(repo, "scripts", "serve-site.mjs");
const usage = "Usage: npm run serve:site -- [<site folder, default site-dist>] [--port 4190] [--base /lol-draft-prep/]";
let work: string;

beforeAll(() => {
  work = mkdtempSync(path.join(tmpdir(), "junie-serve-site-"));
  writeFileSync(path.join(work, "index.html"), "virtual site");
});

afterAll(() => rmSync(work, { recursive: true, force: true }));

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port assigned");
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

function request(port: number, url: string) {
  return new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
    const req = get({ hostname: "127.0.0.1", port, path: url }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(5000, () => req.destroy(new Error("Request timed out")));
  });
}

async function serve(args: string[], port: number, url: string) {
  const child = spawn(process.execPath, [script, ...args], { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
  const closed = once(child, "close");
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => { stderr += chunk; });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Server did not start")), 10000);
      const onData = (chunk: Buffer) => { if (chunk.toString().includes("serving ")) finish(); };
      const onExit = () => finish(new Error(`Server exited before starting: ${stderr}`));
      const onError = (error: Error) => finish(error);
      function finish(error?: Error) {
        clearTimeout(timer);
        child.stdout.off("data", onData);
        child.off("exit", onExit);
        child.off("error", onError);
        if (error) reject(error);
        else resolve();
      }
      child.stdout.on("data", onData);
      child.once("exit", onExit);
      child.once("error", onError);
    });
    return await request(port, url);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
}

describe("npm run serve:site", () => {
  const badCases: [string, (port: number) => string[], string, string?][] = [
    ["rejects an unknown flag", (port) => ["--port", String(port), "--prot", "4191"], "--prot"],
    ["rejects a short unknown flag", (port) => ["--port", String(port), "-p"], "-p"],
    ["explains that an equals-style flag needs a separate value", (port) => ["--port", String(port), "--port=4191"], "--port=4191", "next argument"],
    ["rejects a port flag without a value", (port) => ["--port", String(port), "--port"], "--port"],
    ["rejects a base flag without a value", (port) => ["--port", String(port), "--base"], "--base"],
    ["rejects a base flag followed by another flag", (port) => ["--base", "--port", String(port)], "--base"],
    ["rejects a port flag followed by another flag", () => ["--port", "--base", "/x/"], "--port"],
    ["rejects an empty flag value", (port) => ["--port", String(port), "--base", ""], "--base"],
    ["rejects a second site folder", (port) => ["first", "--port", String(port), "second"], "second"],
    ["rejects a non-numeric port", () => ["--port", "not-a-port"], "--port"],
    ["rejects a port outside the valid range", () => ["--port", "65536"], "--port"],
    ["rejects a malformed base", (port) => ["--port", String(port), "--base", "bad-base"], "--base"],
    ["reports the first problem rather than a later unknown flag", () => ["--port", "bad-port", "--unknown"], "--port"],
  ];

  it.each(badCases)("%s", async (_name, makeArgs, argument, detail) => {
    const port = await freePort();
    const result = spawnSync(process.execPath, [script, ...makeArgs(port)], { cwd: repo, encoding: "utf8", timeout: 5000 });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(argument);
    if (detail) expect(result.stderr).toContain(detail);
    expect(result.stderr.trim().split(/\r?\n/)).toHaveLength(2);
    expect(result.stderr.trim().endsWith(usage)).toBe(true);
    const probe = createServer();
    await new Promise<void>((resolve, reject) => {
      probe.once("error", reject);
      probe.listen(port, "127.0.0.1", resolve);
    });
    await new Promise<void>((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  });

  it("serves a folder with the default base", async () => {
    const port = await freePort();
    expect(await serve([work, "--port", String(port)], port, "/lol-draft-prep/")).toEqual({ status: 200, body: "virtual site" });
  });

  it.each([
    ["folder before both flags", (port: number) => [work, "--port", String(port), "--base", "/x/"]],
    ["folder after both flags in reverse order", (port: number) => ["--base", "/x/", "--port", String(port), work]],
    ["folder between the flags", (port: number) => ["--port", String(port), work, "--base", "/x/"]],
  ])("serves a custom base with the %s", async (_name, makeArgs) => {
    const port = await freePort();
    expect(await serve(makeArgs(port), port, "/x/")).toEqual({ status: 200, body: "virtual site" });
  });
});
