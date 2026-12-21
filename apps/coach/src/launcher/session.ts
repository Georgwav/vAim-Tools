import { EventEmitter } from "node:events";
import type { FeatureMatrix, PageToCoach } from "@vaim-coach/contracts";
import { CoachBridge, type BridgeOptions, type CoachToPageBody } from "../bridge/bridge.js";
import type { OpenVaimSupervisor, Ready, SupervisorState } from "./supervisor.js";
import { nullLogger, type Logger } from "./types.js";

export interface SessionStatus {
  launcher: SupervisorState;
  /** True once the bridge is attached to at least one openVaim window. */
  injected: boolean;
  features: FeatureMatrix;
}

export type BridgeLike = Pick<CoachBridge, "start" | "close" | "post" | "request" | "features" | "attachedTargets" | "on">;

export interface SessionOptions {
  supervisor: OpenVaimSupervisor;
  /** Loaded fresh on every attach so a rebuilt adapter is picked up after a relaunch. */
  loadBundle: () => Promise<string>;
  allowedOrigins: readonly string[];
  log?: Logger;
  bridgeFactory?: (o: BridgeOptions) => BridgeLike;
}

/**
 * Glues the launcher to the bridge: every time the supervisor reports a debug port
 * (first launch, adoption, or relaunch after an openVaim update) a fresh bridge is attached.
 */
export class CoachSession extends EventEmitter<{
  status: [SessionStatus];
  message: [PageToCoach, string];
  features: [FeatureMatrix];
}> {
  private bridge: BridgeLike | null = null;
  private readonly log: Logger;
  private generation = 0;

  constructor(private readonly opts: SessionOptions) {
    super();
    this.log = opts.log ?? nullLogger;
    const sup = opts.supervisor;
    sup.on("state", () => this.emitStatus());
    sup.on("ready", (r) => void this.attach(r));
    sup.on("exited", () => void this.detach());
  }

  get status(): SessionStatus {
    return {
      launcher: this.opts.supervisor.state,
      injected: (this.bridge?.attachedTargets.length ?? 0) > 0,
      features: this.bridge?.features ?? {},
    };
  }

  /** Fire-and-forget to every window. Returns how many received it; 0 while openVaim is down or not injected. */
  async post(body: CoachToPageBody): Promise<number> {
    return this.bridge ? this.bridge.post(body) : 0;
  }

  /** Request/ack with the adapter. Rejects when openVaim is not attached. */
  async request(body: CoachToPageBody, opts?: { timeoutMs?: number }) {
    if (!this.bridge) throw new Error("openVaim is not attached");
    return this.bridge.request(body, opts);
  }

  async start(): Promise<void> {
    await this.opts.supervisor.start();
  }

  /** Links to the running game only; never starts, closes or restarts it. */
  link(): Promise<boolean> {
    return this.opts.supervisor.link();
  }

  async stop(): Promise<void> {
    this.opts.supervisor.stop();
    await this.detach();
  }

  private emitStatus() {
    this.emit("status", this.status);
  }

  private async attach(r: Ready) {
    const gen = ++this.generation;
    await this.detach(false);
    let bundle: string;
    try {
      bundle = await this.opts.loadBundle();
    } catch (e) {
      this.log.error("session.bundle_load_failed", { err: String(e) });
      return;
    }
    if (gen !== this.generation) return;
    const make = this.opts.bridgeFactory ?? ((o) => new CoachBridge(o));
    const bridgeOpts: BridgeOptions = {
      port: r.port,
      bundle,
      allowedOrigins: this.opts.allowedOrigins,
      log: this.log,
    };
    const b = make(bridgeOpts);
    this.bridge = b;
    b.on("attached", () => this.emitStatus());
    b.on("detached", () => this.emitStatus());
    b.on("features", () => {
      this.emit("features", b.features);
      this.emitStatus();
    });
    b.on("message", (m, id) => this.emit("message", m, id));
    try {
      await b.start();
    } catch (e) {
      this.log.error("session.bridge_start_failed", { err: String(e) });
    }
  }

  private async detach(bump = true) {
    if (bump) this.generation++;
    const b = this.bridge;
    this.bridge = null;
    if (b) await b.close().catch(() => {});
    this.emitStatus();
  }
}
