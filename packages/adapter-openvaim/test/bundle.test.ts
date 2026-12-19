import { describe, expect, it } from "vitest";
/* eslint-disable @typescript-eslint/no-non-null-assertion -- test lookups on a known fixture */
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

describe("in-page bundle", () => {
  it("is a small zero-dep IIFE (no zod)", async () => {
    const out = await build({
      entryPoints: [fileURLToPath(new URL("../src/page.ts", import.meta.url))],
      bundle: true, format: "iife", platform: "browser", target: "chrome120", minify: true, write: false, metafile: true,
    });
    const bytes = out.outputFiles[0]!.contents.length;
    expect(bytes).toBeLessThan(48 * 1024);
    expect(Object.keys(out.metafile.inputs).some((f) => f.includes("zod"))).toBe(false);
  });
});
