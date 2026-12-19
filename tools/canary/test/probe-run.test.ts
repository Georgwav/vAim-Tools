/**
 * End-to-end: a real Chromium with a debug port stands in for openVaim, and a fake adapter
 * reports a feature matrix over the "__coach" binding exactly like the real one. Proves the canary
 * goes red when one probe is deliberately broken. Skipped when no Chromium/Chrome is found
 * (set CANARY_CHROME to point at one).
 */
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { BRIDGE_BINDING, Feature } from "@vaim-coach/contracts";
import { collectFeatures, freePort, killTree, launchWithDebugPort } from "../src/probe-run.js";
import { evaluateMatrix } from "../src/verdict.js";

function findChrome(): string | null {
  const env = process.env["CANARY_CHROME"];
  if (env && existsSync(env)) return env;
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  if (existsSync("/opt/pw-browsers")) {
    for (const d of readdirSync("/opt/pw-browsers")) {
      if (/^chromium-\d+$/.test(d)) candidates.push(join("/opt/pw-browsers", d, "chrome-linux64", "chrome"), join("/opt/pw-browsers", d, "chrome-linux", "chrome"));
    }
  }
  return candidates.find((c) => existsSync(c)) ?? null;
}

const chrome = findChrome();

/** Stand-in for adapter.js: hello, then a feature matrix with `broken` failing. */
function fakeAdapter(broken: string | null): string {
  const features = Object.fromEntries(Feature.options.map((f) => [f, f === broken ? { ok: false, detail: "selector not found" } : { ok: true, detail: "found" }]));
  const msgs = [
    { v: 1, id: "h1", type: "hello", adapterVersion: "test", openVaimVersion: "1.6.2", url: "about:blank" },
    { v: 1, id: "f1", type: "features", features },
  ];
  return `(() => { if (globalThis.__fakeLoaded) return; globalThis.__fakeLoaded = true;
    for (const m of ${JSON.stringify(msgs)}) globalThis[${JSON.stringify(BRIDGE_BINDING)}](JSON.stringify(m)); })();`;
}

const work: string[] = [];
afterAll(async () => { for (const d of work) await rm(d, { recursive: true, force: true }).catch(() => {}); });

async function runAgainst(adapterSource: string, timeoutMs = 20_000) {
  const profile = await mkdtemp(join(tmpdir(), "canary-chrome-"));
  work.push(profile);
  const port = await freePort();
  const child = launchWithDebugPort(chrome as string, port, process.env, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`, "about:blank",
  ]);
  try {
    return await collectFeatures({ port, adapterSource, timeoutMs, settleMs: 2000, screenshotPath: join(profile, "shot.png") });
  } finally {
    killTree(child);
  }
}

describe.skipIf(!chrome)("canary against a live page", () => {
  it("is green when every probe passes", { timeout: 60_000 }, async () => {
    const r = await runAgainst(fakeAdapter(null));
    expect(r.adapterVersion).toBe("test");
    expect(r.matrix).not.toBeNull();
    expect(evaluateMatrix(r.matrix ?? {}).ok).toBe(true);
    expect(r.screenshot).not.toBeNull();
  });

  it("goes red when a probe is deliberately broken", { timeout: 60_000 }, async () => {
    const r = await runAgainst(fakeAdapter("roundHistory"));
    const v = evaluateMatrix(r.matrix ?? {});
    expect(v.ok).toBe(false);
    expect(v.failing).toEqual([{ feature: "roundHistory", detail: "selector not found" }]);
  });

  it("goes red when the adapter never reports", { timeout: 60_000 }, async () => {
    const r = await runAgainst("void 0;", 4000);
    expect(r.matrix).toBeNull();
    expect(evaluateMatrix(r.matrix ?? {}).ok).toBe(false);
  });
});
