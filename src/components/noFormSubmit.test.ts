import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// A frame with `sandbox="allow-scripts"` and no `allow-forms` refuses to submit any <form> before the page's own handler
// runs, so a form-based "Save memo" did nothing there. Everything the screen does goes through plain buttons instead.
const src = path.resolve(import.meta.dirname, "..");
const files = [path.join(src, "App.tsx"), ...readdirSync(import.meta.dirname).filter((name) => name.endsWith(".tsx")).map((name) => path.join(import.meta.dirname, name))];

describe("components stay usable in a sandboxed iframe without allow-forms", () => {
  it("has no <form>, no submit button and no submit handler", () => {
    expect(files.length).toBeGreaterThan(5);
    const offenders = files.filter((file) => /<form\b|type=["']submit["']|onSubmit|requestSubmit|\.submit\(/.test(readFileSync(file, "utf8")));
    expect(offenders.map((file) => path.basename(file))).toEqual([]);
  });
});
