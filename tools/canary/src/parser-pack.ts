import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { sha256File } from "./vrfkit.js";

/**
 * Manifest shipped as parser-pack.json next to the parser pack zip (ARCHITECTURE §11): vrfkit.exe plus
 * its SHA-256 and vrfkit's tools/. Coach verifies every file before it swaps packs.
 * Move this shape to @vaim-coach/contracts (own PR) once Coach's parser updater consumes it.
 */
export interface ParserPackManifest {
  schemaVersion: 1;
  vrfkitVersion: string;
  vrfkitSha256: string;
  files: { path: string; sha256: string }[];
}

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/** packDir holds vrfkit.exe at its root and tools/ beside it. */
export async function buildManifest(packDir: string, vrfkitVersion: string): Promise<ParserPackManifest> {
  const files = (await walk(packDir))
    .map((abs) => ({ abs, path: relative(packDir, abs).split(sep).join("/") }))
    .filter((f) => f.path !== "parser-pack.json")
    .sort((a, b) => a.path.localeCompare(b.path));
  const exe = files.find((f) => f.path === "vrfkit.exe");
  if (!exe) throw new Error(`no vrfkit.exe in ${packDir}`);
  const hashed = await Promise.all(files.map(async (f) => ({ path: f.path, sha256: await sha256File(f.abs) })));
  return {
    schemaVersion: 1,
    vrfkitVersion,
    vrfkitSha256: hashed.find((f) => f.path === "vrfkit.exe")?.sha256 ?? "",
    files: hashed,
  };
}
