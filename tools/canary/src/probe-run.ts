import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { BRIDGE_BINDING, PageToCoach, type FeatureMatrix } from "@vaim-coach/contracts";
import { CdpSession, listTargets } from "./cdp.js";
import { evaluateMatrix } from "./verdict.js";

/**
 * Attaches to a debug port, injects the adapter bundle into every page target and collects the
 * feature matrix it reports over the "__coach" binding. Knows nothing about openVaim itself: the
 * adapter decides which page is openVaim's and what each probe checks (CLAUDE.md rule 2).
 */
export interface ProbeRunOptions {
  port: number;
  adapterSource: string;
  /** Give up after this long without a fully green matrix. */
  timeoutMs: number;
  /** After the first matrix arrives, wait this long for late UI (lobby loads after splash) before settling on red. */
  settleMs: number;
  screenshotPath?: string;
  log?: (msg: string) => void;
}

export interface ProbeRunResult {
  matrix: FeatureMatrix | null;
  adapterVersion: string | null;
  openVaimVersion: string | null;
  url: string | null;
  screenshot: string | null;
  adapterLogs: string[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function collectFeatures(o: ProbeRunOptions): Promise<ProbeRunResult> {
  const log = o.log ?? (() => {});
  const result: ProbeRunResult = { matrix: null, adapterVersion: null, openVaimVersion: null, url: null, screenshot: null, adapterLogs: [] };
  const sessions = new Map<string, CdpSession>();
  let reporter: CdpSession | null = null;
  let firstMatrixAt = 0;
  const deadline = Date.now() + o.timeoutMs;

  try {
    while (Date.now() < deadline) {
      for (const t of await listTargets(o.port)) {
        if (t.type !== "page" || !t.webSocketDebuggerUrl || sessions.has(t.id)) continue;
        try {
          const s = await CdpSession.connect(t.webSocketDebuggerUrl);
          sessions.set(t.id, s);
          s.on("Runtime.bindingCalled", (p) => {
            if (p["name"] !== BRIDGE_BINDING || typeof p["payload"] !== "string") return;
            let json: unknown;
            try { json = JSON.parse(p["payload"]); } catch { return; }
            const msg = PageToCoach.safeParse(json);
            if (!msg.success) { result.adapterLogs.push(`invalid PageToCoach: ${msg.error.message.slice(0, 300)}`); return; }
            const m = msg.data;
            if (m.type === "hello") { result.adapterVersion = m.adapterVersion; result.openVaimVersion = m.openVaimVersion; result.url = m.url; }
            else if (m.type === "features") { result.matrix = m.features; reporter = s; if (!firstMatrixAt) firstMatrixAt = Date.now(); }
            else if (m.type === "log") result.adapterLogs.push(`${m.level}: ${m.msg}`);
          });
          await s.send("Runtime.enable");
          await s.send("Page.enable");
          await s.send("Runtime.addBinding", { name: BRIDGE_BINDING });
          await s.send("Page.addScriptToEvaluateOnNewDocument", { source: o.adapterSource });
          await s.send("Runtime.evaluate", { expression: o.adapterSource, awaitPromise: false });
          log(`injected adapter into ${t.url}`);
        } catch (e) {
          log(`attach ${t.url} failed: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      if (result.matrix && evaluateMatrix(result.matrix).ok) break;
      if (firstMatrixAt && Date.now() - firstMatrixAt > o.settleMs) break;
      await sleep(500);
    }

    const shot = (reporter ?? sessions.values().next().value) as CdpSession | undefined;
    if (o.screenshotPath && shot) {
      try {
        const { data } = await shot.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
        await writeFile(o.screenshotPath, Buffer.from(data, "base64"));
        result.screenshot = o.screenshotPath;
      } catch (e) {
        log(`screenshot failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } finally {
    for (const s of sessions.values()) s.close();
  }
  return result;
}

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => (addr && typeof addr === "object" ? resolve(addr.port) : reject(new Error("no port"))));
    });
  });
}

/** Start an Electron/Chromium app with a debug port. env must carry AIM_PROFILE for openVaim (rule 9). */
export function launchWithDebugPort(exe: string, port: number, env: NodeJS.ProcessEnv, extraArgs: string[] = []): ChildProcess {
  return spawn(exe, [`--remote-debugging-port=${port}`, ...extraArgs], {
    env,
    stdio: "ignore",
    detached: process.platform !== "win32",
    windowsHide: false,
  });
}

/** Kill the whole tree: Electron spawns renderer/GPU children. */
export function killTree(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGKILL");
  } catch {
    child.kill("SIGKILL");
  }
}
