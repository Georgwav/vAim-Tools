import { execFile } from "node:child_process";

/** System.Windows.Forms.Keys.Shift */
const SHIFT_MASK = 0x10000;

export interface KillSwitchDeps {
  argv: readonly string[];
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  /** Returns WinForms ModifierKeys as an integer, or null if it could not be read. */
  readModifierKeys(): Promise<number | null>;
}

export const defaultKillSwitchDeps: KillSwitchDeps = {
  argv: process.argv,
  env: process.env,
  platform: process.platform,
  readModifierKeys() {
    return new Promise((resolve) => {
      execFile(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Add-Type -AssemblyName System.Windows.Forms; [int][System.Windows.Forms.Control]::ModifierKeys",
        ],
        { windowsHide: true, timeout: 3_000 },
        (err, stdout) => {
          const n = Number.parseInt(String(stdout).trim(), 10);
          resolve(err || Number.isNaN(n) ? null : n);
        },
      );
    });
  },
};

export type VanillaReason = "shift" | "flag" | "env";

/**
 * Kill switch (§4.5): Shift held while Coach starts, `--vanilla`, or VAIM_COACH_VANILLA=1
 * → launch openVaim with no debug port and no injection.
 */
export async function vanillaRequested(
  deps: KillSwitchDeps = defaultKillSwitchDeps,
): Promise<VanillaReason | null> {
  if (deps.argv.includes("--vanilla")) return "flag";
  if (deps.env.VAIM_COACH_VANILLA === "1") return "env";
  if (deps.platform !== "win32") return null;
  const mods = await deps.readModifierKeys();
  return mods !== null && (mods & SHIFT_MASK) !== 0 ? "shift" : null;
}
