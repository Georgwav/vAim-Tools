import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PageToCoach } from "@vaim-coach/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isAlive } from "../processes.js";
import { CoachSession } from "../session.js";
import { OpenVaimSupervisor, type Ready, type SupervisorState } from "../supervisor.js";
import { FAKE_OPENVAIM, findChrome, must, rmQuiet, startPageServer, tempProfile, TEST_BUNDLE, waitFor } from "./fixtures/env.js";
import { fakeRegistryOps } from "./fixtures/fakeProcessOps.js";

const chrome = findChrome();

/**
 * Done-when for T1: launches "openVaim" with a temp profile, injects a test script,
 * and survives a simulated quick-update relaunch (which drops our debug-port arg).
 * The stand-in is fake-openvaim.mjs wrapping a real headless Chromium, so CDP is real.
 */
describe.skipIf(!chrome)("launcher + bridge end to end", { timeout: 90_000 }, () => {
  let profile: string;
  let reg: string;
  let server: Awaited<ReturnType<typeof startPageServer>>;
  let sup: OpenVaimSupervisor;
  let session: CoachSession;
  const ready: Ready[] = [];
  const states: SupervisorState["kind"][] = [];
  const got: PageToCoach[] = [];

  const entries = () =>
    fs
      .readdirSync(reg)
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(reg, f), "utf8")) as { pid: number; args: string[]; profile: string };
        } catch {
          return null;
        }
      })
      .filter((e) => e !== null);

  beforeAll(async () => {
    profile = tempProfile();
    reg = fs.mkdtempSync(path.join(os.tmpdir(), "vaim-coach-reg-"));
    server = await startPageServer();
    sup = new OpenVaimSupervisor({
      exePath: process.execPath,
      prefixArgs: [FAKE_OPENVAIM],
      env: { ...process.env, AIM_PROFILE: profile, FAKE_REG: reg, FAKE_CHROME: must(chrome), FAKE_URL: server.origin + "/" },
      processOps: fakeRegistryOps(reg),
      pollMs: 150,
      settleMs: 300,
      relaunchWindowMs: 4_000,
      closeTimeoutMs: 10_000,
    });
    sup.on("ready", (r) => ready.push(r));
    sup.on("state", (s) => states.push(s.kind));
    session = new CoachSession({
      supervisor: sup,
      loadBundle: async () => TEST_BUNDLE,
      allowedOrigins: [server.origin],
    });
    session.on("message", (m) => got.push(m));
  });

  afterAll(async () => {
    await session?.stop();
    for (const e of entries()) fs.writeFileSync(path.join(reg, `${e.pid}.close`), "1");
    await new Promise((r) => setTimeout(r, 800));
    await server?.close();
    rmQuiet(profile);
    rmQuiet(reg);
  });

  it("launches with a random debug port and the temp profile, then injects", async () => {
    await session.start();
    expect(ready).toHaveLength(1);
    expect(must(ready[0]).how).toBe("spawned");
    const e = must(entries()[0]);
    expect(e.profile).toBe(profile);
    expect(e.args).toContain(`--remote-debugging-port=${must(ready[0]).port}`);
    await waitFor(() => session.status.features.lobbyButton?.ok, 20_000, "features");
    expect(session.status.injected).toBe(true);
    expect(session.status.launcher).toMatchObject({ kind: "attached", port: must(ready[0]).port });
    expect(await session.request({ type: "setBadge", count: 1 })).toMatchObject({ ok: true });
  });

  it("survives a quick-update relaunch: closes the unhooked window gracefully and re-hooks", async () => {
    const first = must(ready[0]);
    const hellos = () => got.filter((m) => m.type === "hello").length;
    const h0 = hellos();
    fs.writeFileSync(path.join(reg, `${first.pid}.update`), "1");

    await waitFor(() => ready.length === 2, 30_000, "relaunch");
    const second = must(ready[1]);
    expect(second.how).toBe("relaunched");
    expect(second.pid).not.toBe(first.pid);
    expect(isAlive(first.pid)).toBe(false);

    // The unhooked copy the "updater" started got a graceful close (its storage flushed), not a kill.
    const flushed = fs.readdirSync(reg).filter((f) => f.endsWith(".flushed"));
    expect(flushed).toHaveLength(1);
    expect(flushed[0]).not.toBe(`${second.pid}.flushed`);

    // Only our hooked instance is left, still on the temp profile.
    await waitFor(() => entries().length === 1, 10_000, "single instance");
    expect(entries()[0]).toMatchObject({ pid: second.pid, profile });
    expect(must(entries()[0]).args).toContain(`--remote-debugging-port=${second.port}`);

    await waitFor(() => hellos() > h0 && session.status.injected, 20_000, "re-injected");
    expect(await session.request({ type: "setBadge", count: 2 })).toMatchObject({ ok: true, result: { badge: 2 } });
    expect(states).toContain("waiting-relaunch");
  });

  it("stops quietly when the user closes openVaim", async () => {
    const pid = must(ready[1]).pid;
    fs.writeFileSync(path.join(reg, `${pid}.close`), "1");
    await waitFor(() => sup.state.kind === "stopped", 20_000, "stopped");
    expect(sup.state).toMatchObject({ kind: "stopped", reason: "openVaim closed" });
    expect(session.status.injected).toBe(false);
    expect(ready).toHaveLength(2);
  });
});
