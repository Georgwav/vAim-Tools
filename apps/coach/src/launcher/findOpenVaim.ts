import path from "node:path";
import { execFile } from "node:child_process";
import { access } from "node:fs/promises";

export const OPENVAIM_EXE = "openVaim.exe";

export type FoundBy = "config" | "default" | "registry";

export interface FindDeps {
  env: NodeJS.ProcessEnv;
  exists(p: string): Promise<boolean>;
  /** Raw `reg query` output for the uninstall keys. Empty string when unavailable. */
  regQuery(): Promise<string>;
}

export interface FoundOpenVaim {
  exePath: string;
  foundBy: FoundBy;
}

const UNINSTALL_KEYS = [
  "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
  "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
  "HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
];

function regQueryKey(key: string): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      "reg",
      ["query", key, "/s", "/f", "openVaim"],
      { windowsHide: true, timeout: 5_000 },
      (err, stdout) => resolve(err ? "" : stdout),
    );
  });
}

export const defaultFindDeps: FindDeps = {
  env: process.env,
  async exists(p) {
    try {
      await access(p);
      return true;
    } catch {
      return false;
    }
  },
  async regQuery() {
    if (process.platform !== "win32") return "";
    const out = await Promise.all(UNINSTALL_KEYS.map(regQueryKey));
    return out.join("\n");
  },
};

/**
 * Pulls candidate exe paths out of `reg query ... /s /f openVaim` output.
 * Looks at InstallLocation (dir) and DisplayIcon / UninstallString (file paths).
 */
export function parseRegistryCandidates(regOutput: string): string[] {
  const out: string[] = [];
  const re = /^\s*(InstallLocation|DisplayIcon)\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/gim;
  for (const m of regOutput.matchAll(re)) {
    const name = (m[1] ?? "").toLowerCase();
    let value = (m[2] ?? "").trim();
    if (name === "displayicon") {
      value = value.replace(/^"/, "").replace(/"?,\s*-?\d+$/, "").replace(/"$/, "");
      if (!value.toLowerCase().endsWith(OPENVAIM_EXE.toLowerCase())) {
        value = path.win32.join(path.win32.dirname(value), OPENVAIM_EXE);
      }
      out.push(value);
    } else {
      out.push(path.win32.join(value.replace(/^"|"$/g, ""), OPENVAIM_EXE));
    }
  }
  return [...new Set(out)];
}

/**
 * Finds openVaim.exe: configured path → default per-user install → registry.
 * Returns null when nothing is found; the caller then asks the user once and saves the answer to config.
 */
export async function findOpenVaim(
  opts: { configuredPath?: string | undefined },
  deps: FindDeps = defaultFindDeps,
): Promise<FoundOpenVaim | null> {
  if (opts.configuredPath && (await deps.exists(opts.configuredPath))) {
    return { exePath: opts.configuredPath, foundBy: "config" };
  }
  const local = deps.env.LOCALAPPDATA;
  if (local) {
    const p = path.win32.join(local, "Programs", "openVaim", OPENVAIM_EXE);
    if (await deps.exists(p)) return { exePath: p, foundBy: "default" };
  }
  for (const p of parseRegistryCandidates(await deps.regQuery())) {
    if (await deps.exists(p)) return { exePath: p, foundBy: "registry" };
  }
  return null;
}
