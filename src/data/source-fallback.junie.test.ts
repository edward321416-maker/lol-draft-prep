// Tests written by Junie.
import { afterEach, describe, expect, it, vi } from "vitest";
import { chooseSource } from "./source.ts";

const answer = (body: unknown, ok = true, status = 200) => () =>
  Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
const unreadable = (status = 200) => () => Promise.resolve({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.reject(new Error("not JSON")),
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock("../demo.ts");
  vi.resetModules();
});

describe("source fallback", () => {
  it("quietly uses fixtures when the endpoint selects them", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(answer({ kind: "fixture" }));
    expect(source.kind).toBe("fixture");
    expect(source.fallback).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it("quietly uses fixtures without requesting a server in the offline demo", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.doMock("../demo.ts", () => ({ OFFLINE_DEMO: true }));
    const { chooseSource: offlineChooseSource } = await import("./source.ts");
    const fetchJson = vi.fn(answer({ kind: "local" }));
    const source = await offlineChooseSource(fetchJson, { staticData: true });
    expect(source.kind).toBe("fixture");
    expect(source.fallback).toBeUndefined();
    expect(fetchJson).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ["a network error", () => Promise.reject(new Error("offline"))],
    ["a 404", answer({}, false, 404)],
    ["a non-JSON answer", unreadable()],
  ])("quietly uses fixtures for %s in a plain static build", async (_description, fetchJson) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(fetchJson, { staticData: false });
    expect(source.kind).toBe("fixture");
    expect(source.fallback).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns once with the status and server error when the endpoint fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(answer({ error: "Cannot read example folder" }, false, 500));
    expect(source.kind).toBe("fixture");
    expect(source.fallback).toEqual({ reason: "http-error", status: 500 });
    expect((await source.loadGames()).length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.join(" ")).toContain("500");
    expect(warn.mock.calls[0]?.join(" ")).toContain("Cannot read example folder");
  });

  it("warns once with the status when the error body is unreadable", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(unreadable(503));
    expect(source.fallback).toEqual({ reason: "http-error", status: 503 });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.join(" ")).toContain("503");
  });

  it("warns when a 404 identifies itself as an endpoint error", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(answer({ error: "Data folder missing" }, false, 404));
    expect(source.fallback).toEqual({ reason: "http-error", status: 404 });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.join(" ")).toContain("Data folder missing");
  });

  it("warns once when the static source cannot be fetched", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(() => Promise.reject(new Error("offline")), { staticData: true });
    expect(source.kind).toBe("fixture");
    expect(source.fallback).toEqual({ reason: "unavailable" });
    expect(warn).toHaveBeenCalledOnce();
  });

  it("warns once when the static source answers with a failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(answer({ error: "missing source" }, false, 404), { staticData: true });
    expect(source.fallback).toEqual({ reason: "http-error", status: 404 });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.join(" ")).toContain("404");
    expect(warn.mock.calls[0]?.join(" ")).toContain("missing source");
  });

  it.each([
    ["non-JSON", unreadable()],
    ["fixture", answer({ kind: "fixture" })],
    ["null", answer(null)],
    ["an unknown kind", answer({ kind: "other" })],
  ])("warns once for a static source with %s content", async (_description, fetchJson) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource(fetchJson, { staticData: true });
    expect(source.kind).toBe("fixture");
    expect(source.fallback).toEqual({ reason: "invalid-response", status: 200 });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.join(" ")).toContain("200");
  });

  it("loads a valid static local source from the static games file without warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const urls: string[] = [];
    const fetchJson = (url: string) => {
      urls.push(url);
      return url.endsWith("source.json") ? answer({ kind: "local", games: 1 })() : answer({ games: [] })();
    };
    const source = await chooseSource(fetchJson, { staticData: true });
    expect(source.kind).toBe("local");
    expect(source.fallback).toBeUndefined();
    await source.loadGames();
    expect(urls[0]).toMatch(/api\/source\.json$/);
    expect(urls[1]).toMatch(/api\/games\.json$/);
    expect(warn).not.toHaveBeenCalled();
  });

  it("leaves a later games failure as an error without a fallback warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await chooseSource((url) => url.endsWith("source") ? answer({ kind: "local" })() : answer({}, false, 500)());
    expect(source.kind).toBe("local");
    await expect(source.loadGames()).rejects.toThrow("500");
    expect(warn).not.toHaveBeenCalled();
  });
});
