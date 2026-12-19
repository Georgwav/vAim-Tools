import fs from "node:fs";
import path from "node:path";

/** Finds a Chrome/Chromium for the real-CDP tests. Returns null to skip them. */
export function findChrome(): string | null {
  const c = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const p of c) if (p && fs.existsSync(p)) return p;
  return null;
}

export const FAKE_OPENVAIM = path.join(import.meta.dirname, "fake-openvaim.mjs");

import http from "node:http";
import os from "node:os";

/** Serves a tiny "lobby" page. Origin is http://127.0.0.1:<port>. */
export async function startPageServer(): Promise<{ origin: string; port: number; close(): Promise<void> }> {
  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<!doctype html><title>fake openVaim</title><div id="lobby">lobby</div>`);
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const port = (srv.address() as { port: number }).port;
  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(() => r()); }),
  };
}

export async function waitFor<T>(fn: () => T | Promise<T>, timeoutMs = 15_000, label = "condition"): Promise<NonNullable<T>> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v as NonNullable<T>;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Narrow away null/undefined in tests, failing loudly. */
export function must<T>(v: T | null | undefined, what = "value"): T {
  if (v === null || v === undefined) throw new Error(`missing ${what}`);
  return v;
}

/** Best-effort temp cleanup; Chromium can hold files open briefly on Windows. */
export function rmQuiet(p: string): void {
  try {
    fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // left for the OS temp cleaner
  }
}

/** Temp dir to use as AIM_PROFILE (rule 9: never the real profile). */
export function tempProfile(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "vaim-coach-profile-"));
}

/**
 * A stand-in adapter bundle speaking the bridge contract: hello + features on load,
 * acks setBadge/reprobe/triggerUpdater, and on requestDrills sends two invalid messages then a valid one.
 */
export const TEST_BUNDLE = `
var mkid = function(){ return "p-" + Math.random().toString(36).slice(2); };
var send = function(m){ m.v = 1; if (!m.id) m.id = mkid(); window.__coach(JSON.stringify(m)); };
send({ type: "hello", adapterVersion: "test", openVaimVersion: null, url: location.href });
var probe = function(){ send({ type: "features", features: {
  lobbyButton: { ok: !!document.getElementById("lobby"), detail: "#lobby" },
  updaterTrigger: { ok: false, detail: "missing" }
}}); };
probe();
window.__coachReceive = function(m){
  if (m.type === "reprobe") { probe(); send({ type: "ack", id: m.id, ok: true, error: null }); }
  else if (m.type === "setBadge") send({ type: "ack", id: m.id, ok: true, error: null, result: { badge: m.count } });
  else if (m.type === "triggerUpdater") send({ type: "ack", id: m.id, ok: false, error: "updaterTrigger probe failed" });
  else if (m.type === "requestDrills") {
    window.__coach("not json");
    window.__coach(JSON.stringify({ v: 9, id: "x", type: "hello" }));
    send({ type: "drills", drills: [] });
  }
};
`;
