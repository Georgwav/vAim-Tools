import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import CDP from "chrome-remote-interface";
import {
  BRIDGE_BINDING,
  BRIDGE_PROTOCOL,
  CoachToPage,
  PageToCoach,
  type FeatureMatrix,
} from "@vaim-coach/contracts";
import { nullLogger, type Logger } from "../launcher/types.js";
import { deliverExpression, wrapBundle } from "./inject.js";

/** Payloads larger than this from the page are dropped. */
export const MAX_PAYLOAD_BYTES = 256 * 1024;

type Ack = Extract<PageToCoach, { type: "ack" }>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A CoachToPage message without the envelope; the bridge fills in `v` and `id`. */
export type CoachToPageBody = DistributiveOmit<CoachToPage, "v" | "id">;

export interface BridgeOptions {
  port: number;
  /** The adapter bundle (esbuild IIFE). Wrapped before injection. */
  bundle: string;
  /** Origins the bundle may run in (openVaim's local server). */
  allowedOrigins: readonly string[];
  log?: Logger;
  /** How often to look for new windows/targets. */
  pollMs?: number;
}

interface Attached {
  id: string;
  client: CDP.Client;
}

interface Pending {
  resolve(a: Ack): void;
  reject(e: Error): void;
  timer: NodeJS.Timeout;
}

/**
 * CDP bridge (ARCHITECTURE §4.2–4.3). Attaches to every page target on 127.0.0.1:<port>,
 * injects the adapter into the current and every future document, and moves messages both ways:
 *   page → Coach: Runtime.addBinding("__coach") → Runtime.bindingCalled
 *   Coach → page: Runtime.evaluate(window.__coachReceive(msg))
 * Everything crossing the boundary is parsed with the bridge contracts.
 */
export class CoachBridge extends EventEmitter<{
  attached: [string];
  detached: [string];
  message: [PageToCoach, string];
  features: [FeatureMatrix, string];
}> {
  private readonly log: Logger;
  private readonly source: string;
  private readonly targets = new Map<string, Attached>();
  private readonly connecting = new Set<string>();
  private readonly featureByTarget = new Map<string, FeatureMatrix>();
  private readonly pending = new Map<string, Pending>();
  private timer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(private readonly opts: BridgeOptions) {
    super();
    this.log = opts.log ?? nullLogger;
    this.source = wrapBundle(opts.bundle, { allowedOrigins: opts.allowedOrigins });
  }

  async start(): Promise<void> {
    await this.scan();
    this.timer = setInterval(() => void this.scan(), this.opts.pollMs ?? 1_000);
    this.timer.unref();
  }

  /** Feature matrix over all windows: a feature is ok only if every window that reported it says ok. */
  get features(): FeatureMatrix {
    const out: FeatureMatrix = {};
    for (const m of this.featureByTarget.values()) {
      for (const [k, v] of Object.entries(m) as [keyof FeatureMatrix, NonNullable<FeatureMatrix[keyof FeatureMatrix]>][]) {
        const prev = out[k];
        out[k] = prev && !prev.ok ? prev : v;
      }
    }
    return out;
  }

  get attachedTargets(): string[] {
    return [...this.targets.keys()];
  }

  /** Fire-and-forget. Returns how many windows had a receiver. */
  async post(body: CoachToPageBody, targetId?: string): Promise<number> {
    return this.deliver(this.envelope(body), targetId);
  }

  /**
   * Sends a message and waits for the adapter's `ack` with the same id.
   * Goes to one window (the given one, else the first attached). Rejects on timeout or if nothing received it.
   */
  async request(body: CoachToPageBody, opts: { targetId?: string; timeoutMs?: number } = {}): Promise<Ack> {
    const msg = this.envelope(body);
    const targetId = opts.targetId ?? this.attachedTargets[0];
    if (!targetId) throw new Error("openVaim is not attached");
    const ack = new Promise<Ack>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(msg.id);
        reject(new Error(`no ack for ${msg.type} within ${opts.timeoutMs ?? 10_000} ms`));
      }, opts.timeoutMs ?? 10_000);
      timer.unref();
      this.pending.set(msg.id, { resolve, reject, timer });
    });
    const n = await this.deliver(msg, targetId);
    if (n === 0) {
      this.settle(msg.id, new Error("adapter not loaded in openVaim"));
    }
    return ack;
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const id of [...this.pending.keys()]) this.settle(id, new Error("bridge closed"));
    await Promise.all([...this.targets.values()].map((t) => t.client.close().catch(() => {})));
    this.targets.clear();
  }

  private envelope(body: CoachToPageBody): CoachToPage {
    return CoachToPage.parse({ ...body, v: BRIDGE_PROTOCOL, id: randomUUID() });
  }

  private settle(id: string, result: Ack | Error) {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    clearTimeout(p.timer);
    if (result instanceof Error) p.reject(result);
    else p.resolve(result);
  }

  private async deliver(msg: CoachToPage, targetId?: string): Promise<number> {
    const expr = deliverExpression(msg);
    const list = targetId
      ? [this.targets.get(targetId)].filter((t): t is Attached => !!t)
      : [...this.targets.values()];
    let delivered = 0;
    await Promise.all(
      list.map(async (t) => {
        try {
          const r = await t.client.Runtime.evaluate({ expression: expr, silent: true, returnByValue: true });
          if (r.result.value === true) delivered++;
        } catch (e) {
          this.log.warn("bridge.send_failed", { target: t.id, err: String(e) });
        }
      }),
    );
    return delivered;
  }

  private async scan(): Promise<void> {
    if (this.closed) return;
    let list: CDP.Target[];
    try {
      list = await CDP.List({ host: "127.0.0.1", port: this.opts.port });
    } catch (e) {
      this.log.debug("bridge.list_failed", { err: String(e) });
      return;
    }
    for (const t of list) {
      if (t.type !== "page" || t.url.startsWith("devtools://")) continue;
      if (this.targets.has(t.id) || this.connecting.has(t.id)) continue;
      this.connecting.add(t.id);
      void this.attach(t).finally(() => this.connecting.delete(t.id));
    }
  }

  private async attach(t: CDP.Target): Promise<void> {
    let client: CDP.Client;
    try {
      client = await CDP({ host: "127.0.0.1", port: this.opts.port, target: t.id, local: true });
    } catch (e) {
      this.log.warn("bridge.attach_failed", { target: t.id, err: String(e) });
      return;
    }
    if (this.closed) {
      await client.close().catch(() => {});
      return;
    }
    client.on("disconnect", () => {
      if (!this.targets.delete(t.id)) return;
      this.featureByTarget.delete(t.id);
      this.log.info("bridge.detached", { target: t.id });
      this.emit("detached", t.id);
    });
    client.Runtime.on("bindingCalled", (ev) => {
      if (ev.name === BRIDGE_BINDING) this.onBinding(ev.payload, t.id);
    });
    try {
      await client.Runtime.enable();
      await client.Page.enable();
      await client.Runtime.addBinding({ name: BRIDGE_BINDING });
      await client.Page.addScriptToEvaluateOnNewDocument({ source: this.source });
      this.targets.set(t.id, { id: t.id, client });
      // Also run once in the document that is already loaded.
      await client.Runtime.evaluate({ expression: this.source, silent: true });
    } catch (e) {
      this.log.warn("bridge.inject_failed", { target: t.id, err: String(e) });
      this.targets.delete(t.id);
      await client.close().catch(() => {});
      return;
    }
    this.log.info("bridge.attached", { target: t.id, url: t.url });
    this.emit("attached", t.id);
  }

  private onBinding(payload: string, targetId: string): void {
    if (payload.length > MAX_PAYLOAD_BYTES) {
      this.log.warn("bridge.payload_too_large", { target: targetId, bytes: payload.length });
      return;
    }
    let msg: PageToCoach;
    try {
      msg = PageToCoach.parse(JSON.parse(payload));
    } catch (e) {
      this.log.warn("bridge.bad_message", { target: targetId, err: String(e).slice(0, 500) });
      return;
    }
    switch (msg.type) {
      case "features":
        this.featureByTarget.set(targetId, msg.features);
        this.emit("features", msg.features, targetId);
        break;
      case "ack":
        this.settle(msg.id, msg);
        break;
      case "log":
        this.log[msg.level]("page.log", { target: targetId, msg: msg.msg });
        break;
    }
    this.emit("message", msg, targetId);
  }
}
