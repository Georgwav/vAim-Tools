import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildManifest } from "../src/parser-pack.js";

const dirs: string[] = [];
afterAll(async () => { for (const d of dirs) await rm(d, { recursive: true, force: true }); });

describe("parser pack manifest", () => {
  it("hashes vrfkit.exe and every tool file, sorted, with forward slashes", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pack-"));
    dirs.push(dir);
    await mkdir(join(dir, "tools"));
    await writeFile(join(dir, "vrfkit.exe"), "exe");
    await writeFile(join(dir, "tools", "extract_rounds.py"), "py");
    await writeFile(join(dir, "parser-pack.json"), "{}");
    const m = await buildManifest(dir, "0.9.0");
    const sha = (s: string) => createHash("sha256").update(s).digest("hex");
    expect(m).toEqual({
      schemaVersion: 1,
      vrfkitVersion: "0.9.0",
      vrfkitSha256: sha("exe"),
      files: [
        { path: "tools/extract_rounds.py", sha256: sha("py") },
        { path: "vrfkit.exe", sha256: sha("exe") },
      ],
    });
  });

  it("refuses a pack without vrfkit.exe", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pack-"));
    dirs.push(dir);
    await expect(buildManifest(dir, "0.9.0")).rejects.toThrow(/no vrfkit.exe/);
  });
});
