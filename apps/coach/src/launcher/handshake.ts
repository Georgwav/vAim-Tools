/**
 * The two small files that let a game which knows Coach (vAim) start and find it without a restart (contracts
 * ATTACH_FLAG): Coach writes launch.json, the game writes game.json.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { GameInfo, LaunchInfo } from "@vaim-coach/contracts";

export async function writeLaunchInfo(path: string, info: { exe: string; version: string }): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.tmp`, JSON.stringify(LaunchInfo.parse({ v: 1, attach: true, ...info })));
  await rename(`${path}.tmp`, path);
}

/** game.json, or null when missing or broken. The caller checks that the game still runs and answers. */
export async function readGameInfo(path: string): Promise<GameInfo | null> {
  try {
    return GameInfo.parse(JSON.parse(await readFile(path, "utf8")));
  } catch {
    return null;
  }
}
