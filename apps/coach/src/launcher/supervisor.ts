import { spawn as nodeSpawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import { freeLocalPort } from "./ports.js";
import { waitForDebugger } from "./debugger.js";
import { nullLogger, type Logger, type OpenVaimProcess, type ProcessOps } from "./types.js";

export type SupervisorState =
  | { kind: "idle" }
  | { kind: "launching" }
  | { kind: "attached"; pid: number; port: number }
  | { kind: "vanilla"; pid: number }
  | { kind: "unhooked-running"; pid: number }
  | { kind: "waiting-relaunch"; since: number }
  | { kind: "stopped"; reason: string }
  | { kind: "failed"; reason: string };

export interface Ready {
  pid: number;
  port: number;
  /** "spawned" = we started it, "adopted" = it was already running with a debug port (Coach restarted). */
  how: "spawned" | "adopted" | "relaunched";
}

export interface SupervisorOptions {
  exePath: string;
  /** Extra args placed before ours. Used by tests to run a Node script as the "exe". */
  prefixArgs?: string[];
  /** Env for openVaim. Tests must set AIM_PROFILE to a temp dir here. */
  env?: NodeJS.ProcessEnv;
  /** Kill switch: start openVaim with no debug port and never inject. */
  vanilla?: boolean;
  /** If openVaim is already running without our port at start: close it gracefully and relaunch hooked. */
  takeoverOnStart?: boolean;
  processOps: ProcessOps;
  log?: Logger;
  /** How long to wait for openVaim to come back after it exits with no updater seen. */
  relaunchWindowMs?: number;
  /** How long to wait while an updater/installer process is running. */
  updaterWindowMs?: number;
  pollMs?: number;
  /** Let a freshly relaunched unhooked window finish loading before we close it. */
  settleMs?: number;
  closeTimeoutMs?: number;
  debuggerTimeoutMs?: number;
  /** Loop guard: at most this many relaunches per `relaunchBudgetWindowMs`. */
  maxRelaunches?: number;
  relaunchBudgetWindowMs?: number;
  spawnImpl?: (cmd: string, args: string[], opts: SpawnOptions) => ChildProcess;
  portImpl?: () => Promise<number>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Owns the openVaim process lifecycle (§4.1, §4.4, §4.5):
 * spawn with a random debug port → wait for DevTools → "ready";
 * on exit, watch for openVaim's quick-update relaunch (which drops our args),
 * close that window gracefully and relaunch it hooked.
 *
 * It never force-kills openVaim. If a graceful close fails, Coach features stay off and the game keeps running.
 */
export class OpenVaimSupervisor extends EventEmitter<{
  state: [SupervisorState];
  ready: [Ready];
  exited: [{ pid: number }];
}> {
  private _state: SupervisorState = { kind: "idle" };
  private child: ChildProcess | null = null;
  private watchedPid: number | null = null;
  private stopped = false;
  private relaunchTimes: number[] = [];
  private readonly log: Logger;
  private readonly o: Required<
    Pick<
      SupervisorOptions,
      | "relaunchWindowMs"
      | "updaterWindowMs"
      | "pollMs"
      | "settleMs"
      | "closeTimeoutMs"
      | "debuggerTimeoutMs"
      | "maxRelaunches"
      | "relaunchBudgetWindowMs"
    >
  >;

  constructor(private readonly opts: SupervisorOptions) {
    super();
    this.log = opts.log ?? nullLogger;
    this.o = {
      relaunchWindowMs: opts.relaunchWindowMs ?? 15_000,
      updaterWindowMs: opts.updaterWindowMs ?? 180_000,
      pollMs: opts.pollMs ?? 1_000,
      settleMs: opts.settleMs ?? 1_500,
      closeTimeoutMs: opts.closeTimeoutMs ?? 15_000,
      debuggerTimeoutMs: opts.debuggerTimeoutMs ?? 30_000,
      maxRelaunches: opts.maxRelaunches ?? 3,
      relaunchBudgetWindowMs: opts.relaunchBudgetWindowMs ?? 5 * 60_000,
    };
  }

  get state(): SupervisorState {
    return this._state;
  }

  private setState(s: SupervisorState) {
    this._state = s;
    this.log.info("launcher.state", { ...s });
    this.emit("state", s);
  }

  async start(): Promise<void> {
    this.stopped = false;
    const ops = this.opts.processOps;

    if (this.opts.vanilla) {
      const child = this.spawnGame([]);
      this.setState({ kind: "vanilla", pid: child.pid ?? -1 });
      child.once("exit", () => this.setState({ kind: "stopped", reason: "openVaim closed (vanilla)" }));
      return;
    }

    const running = await ops.listOpenVaim();
    const hooked = running.find((p) => p.hooked && p.port);
    if (hooked) {
      if (await this.tryAdopt(hooked)) return;
    }
    const unhooked = running.find((p) => !p.hooked);
    if (unhooked) {
      if (!this.opts.takeoverOnStart) {
        this.setState({ kind: "unhooked-running", pid: unhooked.pid });
        return;
      }
      if (!(await this.closeGracefully(unhooked.pid))) return;
    }
    await this.launch("spawned");
  }

  /** Close an unhooked openVaim (if any) and start it again with the hook. For the tray's "Restart with Coach". */
  async restartHooked(): Promise<void> {
    const s = this._state;
    if (s.kind === "unhooked-running" || s.kind === "vanilla") {
      if (!(await this.closeGracefully(s.pid))) return;
    }
    if (this._state.kind !== "attached") await this.launch("spawned");
  }

  /** Stop supervising. Leaves openVaim running. */
  stop(): void {
    this.stopped = true;
    this.child?.unref();
    this.child = null;
    this.watchedPid = null;
    this.setState({ kind: "stopped", reason: "coach stopped" });
  }

  private spawnGame(ourArgs: string[]): ChildProcess {
    const spawn = this.opts.spawnImpl ?? nodeSpawn;
    const args = [...(this.opts.prefixArgs ?? []), ...ourArgs];
    // detached: a Coach crash must never take openVaim down with it.
    const child = spawn(this.opts.exePath, args, {
      detached: true,
      stdio: "ignore",
      env: this.opts.env ?? process.env,
      windowsHide: false,
    });
    child.on("error", (e) => this.log.error("launcher.spawn_error", { err: String(e) }));
    return child;
  }

  private async tryAdopt(p: OpenVaimProcess): Promise<boolean> {
    const port = p.port;
    if (port === undefined) return false;
    try {
      await waitForDebugger({ port, timeoutMs: 3_000 });
    } catch {
      return false;
    }
    this.watch(p.pid, null);
    this.setState({ kind: "attached", pid: p.pid, port });
    this.emit("ready", { pid: p.pid, port, how: "adopted" });
    return true;
  }

  private async launch(how: Ready["how"]): Promise<void> {
    if (this.stopped) return;
    this.setState({ kind: "launching" });
    const port = await (this.opts.portImpl ?? freeLocalPort)();
    const child = this.spawnGame([`--remote-debugging-port=${port}`, "--remote-debugging-address=127.0.0.1"]);
    let exited = false;
    child.once("exit", () => (exited = true));
    try {
      await waitForDebugger({ port, timeoutMs: this.o.debuggerTimeoutMs, aborted: () => exited || this.stopped });
    } catch (e) {
      if (this.stopped) return;
      this.log.error("launcher.debugger_timeout", { port, err: String(e) });
      if (exited) {
        // It may have exited because it self-updated straight away. Watch for the relaunch.
        this.onExit(child.pid ?? -1);
      } else {
        this.setState({ kind: "failed", reason: "openVaim started but DevTools did not answer (injection blocked?)" });
      }
      return;
    }
    const pid = child.pid;
    if (pid === undefined) {
      this.setState({ kind: "failed", reason: "openVaim did not start" });
      return;
    }
    this.watch(pid, child);
    this.setState({ kind: "attached", pid, port });
    this.emit("ready", { pid, port, how });
  }

  private watch(pid: number, child: ChildProcess | null) {
    this.child = child;
    this.watchedPid = pid;
    let fired = false;
    const fire = () => {
      if (fired || this.watchedPid !== pid) return;
      fired = true;
      clearInterval(timer);
      this.onExit(pid);
    };
    child?.once("exit", fire);
    // Adopted processes have no handle; poll as a fallback for both.
    const timer = setInterval(() => {
      if (this.stopped || this.watchedPid !== pid) return clearInterval(timer);
      if (!this.opts.processOps.isAlive(pid)) fire();
    }, this.o.pollMs);
    timer.unref();
  }

  private onExit(pid: number) {
    if (this.stopped) return;
    this.child = null;
    this.watchedPid = null;
    this.log.info("launcher.exited", { pid });
    this.emit("exited", { pid });
    void this.waitForRelaunch();
  }

  /** §4.4: openVaim's quick update relaunches with `spawn(exe, [])`, dropping our port. Catch it and re-hook. */
  private async waitForRelaunch(): Promise<void> {
    const ops = this.opts.processOps;
    const since = Date.now();
    this.setState({ kind: "waiting-relaunch", since });
    let deadline = since + this.o.relaunchWindowMs;
    while (!this.stopped && Date.now() < deadline) {
      if (await ops.updaterRunning()) deadline = Math.max(deadline, Date.now() + this.o.updaterWindowMs);
      const procs = await ops.listOpenVaim();
      const hooked = procs.find((p) => p.hooked && p.port);
      if (hooked && (await this.tryAdopt(hooked))) return;
      const unhooked = procs.find((p) => !p.hooked);
      if (unhooked) {
        if (!this.takeRelaunchBudget()) {
          this.setState({ kind: "unhooked-running", pid: unhooked.pid });
          this.log.warn("launcher.relaunch_budget_exhausted", {});
          return;
        }
        this.log.info("launcher.unhooked_relaunch_seen", { pid: unhooked.pid });
        await sleep(this.o.settleMs);
        if (this.stopped) return;
        if (!(await this.closeGracefully(unhooked.pid))) return;
        await this.launch("relaunched");
        return;
      }
      await sleep(this.o.pollMs);
    }
    if (!this.stopped) this.setState({ kind: "stopped", reason: "openVaim closed" });
  }

  private takeRelaunchBudget(): boolean {
    const now = Date.now();
    this.relaunchTimes = this.relaunchTimes.filter((t) => now - t < this.o.relaunchBudgetWindowMs);
    if (this.relaunchTimes.length >= this.o.maxRelaunches) return false;
    this.relaunchTimes.push(now);
    return true;
  }

  private async closeGracefully(pid: number): Promise<boolean> {
    const ops = this.opts.processOps;
    this.log.info("launcher.request_close", { pid });
    await ops.requestClose(pid);
    const deadline = Date.now() + this.o.closeTimeoutMs;
    while (Date.now() < deadline) {
      if (!ops.isAlive(pid)) return true;
      await sleep(Math.min(200, this.o.pollMs));
    }
    // Never force-kill: unsaved storage matters more than our hook.
    this.setState({ kind: "unhooked-running", pid });
    this.log.warn("launcher.close_timeout", { pid });
    return false;
  }
}
