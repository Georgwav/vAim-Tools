import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import CDP from "chrome-remote-interface";
import type { PageToCoach } from "@vaim-coach/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { waitForDebugger } from "../../launcher/debugger.js";
import { freeLocalPort } from "../../launcher/ports.js";
import { findChrome, must, rmQuiet, startPageServer, TEST_BUNDLE, waitFor } from "../../launcher/__tests__/fixtures/env.js";
import { CoachBridge } from "../bridge.js";

const chrome = findChrome();

describe.skipIf(!chrome)("CoachBridge against real Chromium", { timeout: 60_000 }, () => {
  let proc: ChildProcess;
  let port: number;
  let server: Awaited<ReturnType<typeof startPageServer>>;
  let userData: string;
  let bridge: CoachBridge;
  const got: PageToCoach[] = [];

  beforeAll(async () => {
    server = await startPageServer();
    port = await freeLocalPort();
    userData = fs.mkdtempSync(path.join(os.tmpdir(), "vaim-coach-chrome-"));
    proc = spawn(
      must(chrome),
      [
        "--headless=new",
        "--no-first-run",
        "--disable-gpu",
        `--user-data-dir=${userData}`,
        ...(process.platform === "linux" ? ["--no-sandbox"] : []),
        `--remote-debugging-port=${port}`,
        server.origin + "/",
      ],
      { stdio: "ignore" },
    );
    await waitForDebugger({ port });
    // Wait for the page so the "evaluate once on the current page" path is what injects first.
    await waitFor(async () => (await CDP.List({ port })).some((t) => t.url.startsWith(server.origin)), 15_000, "page");
    bridge = new CoachBridge({ port, bundle: TEST_BUNDLE, allowedOrigins: [server.origin], pollMs: 200 });
    bridge.on("message", (m) => got.push(m));
    await bridge.start();
  }, 60_000);

  afterAll(async () => {
    await bridge?.close();
    proc?.kill();
    await server?.close();
    await new Promise((r) => setTimeout(r, 300));
    rmQuiet(userData);
  });

  it("injects into the already-loaded page and reports the feature matrix", async () => {
    await waitFor(() => got.find((m) => m.type === "hello"), 15_000, "hello");
    await waitFor(() => bridge.features.lobbyButton, 5_000, "features");
    expect(bridge.features).toEqual({
      lobbyButton: { ok: true, detail: "#lobby" },
      updaterTrigger: { ok: false, detail: "missing" },
    });
  });

  it("request → ack round trip, including a failing ack", async () => {
    const ok = await bridge.request({ type: "setBadge", count: 3 });
    expect(ok).toMatchObject({ type: "ack", ok: true, result: { badge: 3 } });
    const bad = await bridge.request({ type: "triggerUpdater" });
    expect(bad).toMatchObject({ ok: false, error: "updaterTrigger probe failed" });
  });

  it("rejects outgoing messages that break the contract", async () => {
    await expect(bridge.post({ type: "setBadge", count: -1 })).rejects.toThrow();
  });

  it("drops incoming messages that fail the contract", async () => {
    const before = got.length;
    expect(await bridge.post({ type: "requestDrills" })).toBe(1);
    await waitFor(() => got.slice(before).find((m) => m.type === "drills"));
    expect(got.slice(before).map((m) => m.type)).toEqual(["drills"]);
  });

  it("re-injects exactly once after a reload, and not into other origins", async () => {
    const target = must((await CDP.List({ port })).find((t) => t.url.startsWith(server.origin)), "target");
    const c = await CDP({ port, target: target.id, local: true });
    try {
      const hellos = () => got.filter((m) => m.type === "hello").length;
      const h0 = hellos();
      await c.Page.enable();
      await c.Page.reload({});
      await waitFor(() => hellos() === h0 + 1, 15_000, "hello after reload");
      // Same server, different origin (localhost vs 127.0.0.1): must not be injected.
      await c.Page.navigate({ url: `http://localhost:${server.port}/` });
      await c.Page.loadEventFired();
      await new Promise((r) => setTimeout(r, 500));
      const r = await c.Runtime.evaluate({ expression: "typeof window.__coachReceive" });
      expect(r.result.value).toBe("undefined");
      expect(hellos()).toBe(h0 + 1);
      // No receiver now → a request fails fast instead of hanging.
      await expect(bridge.request({ type: "reprobe" }, { timeoutMs: 2_000 })).rejects.toThrow(/not loaded/);
    } finally {
      await c.close();
    }
  });
});
