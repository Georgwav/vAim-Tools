import path from "node:path";
import { findOpenVaim, OPENVAIM_EXE, type FindDeps, type FoundOpenVaim } from "./findOpenVaim.js";
import { vanillaRequested, type KillSwitchDeps, type VanillaReason } from "./killSwitch.js";
import { OPENVAIM_ORIGINS } from "./openvaimTarget.js";
import { windowsProcessOps } from "./processes.js";
import { CoachSession } from "./session.js";
import { OpenVaimSupervisor, type SupervisorOptions } from "./supervisor.js";
import type { Logger, ProcessOps } from "./types.js";

export * from "./findOpenVaim.js";
export * from "./killSwitch.js";
export * from "./processes.js";
export * from "./session.js";
export * from "./supervisor.js";
export * from "./tray.js";
export * from "./types.js";
export { OPENVAIM_ORIGINS } from "./openvaimTarget.js";
export { loadAdapterBundle } from "./bundle.js";

export interface CreateLauncherOptions {
  configuredExePath?: string;
  loadBundle: () => Promise<string>;
  log?: Logger;
  /** Env for openVaim. Tests must set AIM_PROFILE to a temp dir. */
  env?: NodeJS.ProcessEnv;
  takeoverOnStart?: boolean;
  processOps?: ProcessOps;
  findDeps?: FindDeps;
  killSwitchDeps?: KillSwitchDeps;
  supervisor?: Partial<SupervisorOptions>;
}

export interface CoachLauncher {
  /** null when openVaim was not found: ask the user once, save to config, call again. */
  found: FoundOpenVaim | null;
  vanilla: VanillaReason | null;
  session: CoachSession | null;
}

/** Wires find → kill switch → supervisor → session. Does not start anything; call session.start(). */
export async function createCoachLauncher(opts: CreateLauncherOptions): Promise<CoachLauncher> {
  const found = await findOpenVaim({ configuredPath: opts.configuredExePath }, opts.findDeps);
  const vanilla = await vanillaRequested(opts.killSwitchDeps);
  if (!found) {
    opts.log?.warn("launcher.not_found", {});
    return { found, vanilla, session: null };
  }
  if (vanilla) opts.log?.info("launcher.vanilla", { reason: vanilla });
  const supervisor = new OpenVaimSupervisor({
    exePath: found.exePath,
    env: opts.env ?? process.env,
    vanilla: !!vanilla,
    takeoverOnStart: opts.takeoverOnStart ?? false,
    processOps: opts.processOps ?? windowsProcessOps({ exeName: path.win32.basename(found.exePath) || OPENVAIM_EXE }),
    ...(opts.log ? { log: opts.log } : {}),
    ...opts.supervisor,
  });
  const session = new CoachSession({
    supervisor,
    loadBundle: opts.loadBundle,
    allowedOrigins: OPENVAIM_ORIGINS,
    ...(opts.log ? { log: opts.log } : {}),
  });
  return { found, vanilla, session };
}
