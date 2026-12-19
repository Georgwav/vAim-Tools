import { readFile } from "node:fs/promises";

/**
 * Reads the adapter bundle built by packages/adapter-openvaim (`pnpm build` → dist/adapter.js).
 * Read on every attach so a rebuilt adapter is picked up after an openVaim relaunch.
 */
export async function loadAdapterBundle(file: string): Promise<string> {
  const src = await readFile(file, "utf8");
  if (!src.trim()) throw new Error(`adapter bundle is empty: ${file}`);
  return src;
}
