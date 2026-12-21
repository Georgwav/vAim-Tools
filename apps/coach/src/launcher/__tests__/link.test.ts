/** Linking to a game that opened its own debug port (contracts ATTACH_FLAG): never starts, closes or restarts it. */
import http from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LaunchInfo } from "@vaim-coach/contracts";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCoachLauncher, readGameInfo, writeLaunchInfo } from "../index.js";
import { OpenVaimSupervisor, type SupervisorOptions } from "../supervisor.js";
import type { OpenVaimProcess, ProcessOps } from "../types.js";
import { rmQuiet } from "./fixtures/env.js";

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((f) => f()));

/** Something that answers like DevTools. */
async function devtools(): Promise<number> {
  const srv = http.createServer((_q, r) => r.end(JSON.stringify({ Browser: "Chrome/1" })));
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  closers.push(() => (srv.closeAllConnections(), srv.close()));
  return (srv.address() as { port: number }).port;
}

function setup(o: Partial<SupervisorOptions> & { procs?: OpenVaimProcess[] } = {}) {
  const alive = new Set([42, 77]);
  const requestClose = vi.fn(async (pid: number) => void alive.delete(pid));
  const spawnImpl = vi.fn(() => { throw new Error("must not start the game"); });
  const processOps: ProcessOps = { listOpenVaim: async () => (o.procs ?? []).filter((p) => alive.has(p.pid)), updaterRunning: async () => false, requestClose, isAlive: (p) => alive.has(p) };
  const sup = new OpenVaimSupervisor({ exePath: "openVaim.exe", takeoverOnStart: true, processOps, spawnImpl: spawnImpl as never, pollMs: 20, settleMs: 40, relaunchWindowMs: 300, ...o });
  closers.push(() => sup.stop());
  return { sup, alive, requestClose, spawnImpl };
}
const unhooked = (pid: number): OpenVaimProcess => ({ pid, commandLine: "openVaim.exe", hooked: false });

describe("link", () => {
  it("attaches to the game's own port, also when openVaim.exe was never found", async () => {
    const port = await devtools();
    for (const exePath of ["openVaim.exe", null]) {
      const { sup, requestClose, spawnImpl } = setup({ exePath, procs: [unhooked(42)], findGame: async () => ({ pid: 42, port }) });
      const ready = vi.fn();
      sup.on("ready", ready);
      expect(await Promise.all([sup.link(), sup.link()])).toEqual([true, true]);
      expect(ready).toHaveBeenCalledTimes(1);
      expect(sup.state).toEqual({ kind: "attached", pid: 42, port });
      expect(requestClose).not.toHaveBeenCalled();
      expect(spawnImpl).not.toHaveBeenCalled();
    }
  });

  it("leaves a running game without a port alone, and ignores a stale game.json", async () => {
    const port = await devtools();
    for (const findGame of [async () => null, async () => ({ pid: 999, port })]) {
      const { sup, requestClose, spawnImpl } = setup({ procs: [unhooked(42)], findGame });
      expect(await sup.link()).toBe(false);
      expect(sup.state.kind).toBe("stopped");
      expect(requestClose).not.toHaveBeenCalled();
      expect(spawnImpl).not.toHaveBeenCalled();
    }
  });

  it("follows the game through a restart without closing the new one", async () => {
    let game = { pid: 42, port: await devtools() };
    const { sup, alive, requestClose } = setup({ procs: [unhooked(77)], findGame: async () => game });
    await sup.link();
    alive.delete(42); // the game restarted: its new process is there before its game.json
    await vi.waitFor(() => expect(sup.state.kind).toBe("waiting-relaunch"));
    await new Promise((r) => setTimeout(r, 100));
    game = { pid: 77, port: game.port };
    await vi.waitFor(() => expect(sup.state).toMatchObject({ kind: "attached", pid: 77 }));
    expect(requestClose).not.toHaveBeenCalled();
  });

  it("a normal start links too instead of restarting the game, and asks before it closes one it can't link to", async () => {
    const port = await devtools();
    const own = setup({ procs: [unhooked(42)], findGame: async () => ({ pid: 42, port }) });
    await own.sup.start();
    expect(own.sup.state.kind).toBe("attached");
    const ask = setup({ procs: [unhooked(42)], confirmTakeover: async () => false });
    await ask.sup.start();
    expect(ask.sup.state).toEqual({ kind: "unhooked-running", pid: 42 });
    expect(ask.requestClose).not.toHaveBeenCalled();
  });

  it("gives a session without an installed openVaim when the game can be linked", async () => {
    const none = { env: {}, exists: async () => false, regQuery: async () => "" };
    const base = { loadBundle: async () => "", findDeps: none, killSwitchDeps: { argv: [], env: {}, platform: "linux" as const, readModifierKeys: async () => null } };
    expect((await createCoachLauncher(base)).session).toBeNull();
    const l = await createCoachLauncher({ ...base, findGame: async () => null });
    await l.session?.start();
    expect(l.session?.status.launcher.kind).toBe("idle");
    await l.session?.stop();
  });

  it("writes launch.json and reads game.json, null when broken", async () => {
    const dir = mkdtempSync(join(tmpdir(), "coach-link-"));
    closers.push(() => rmQuiet(dir));
    await writeLaunchInfo(join(dir, "home", "launch.json"), { exe: "C:\\c\\vaim-coach.exe", version: "0.2.0" });
    expect(LaunchInfo.parse(JSON.parse(readFileSync(join(dir, "home", "launch.json"), "utf8")))).toMatchObject({ attach: true });
    const f = join(dir, "game.json");
    expect(await readGameInfo(f)).toBeNull();
    writeFileSync(f, '{"v":1,"pid":4,"port":"x"}');
    expect(await readGameInfo(f)).toBeNull();
    writeFileSync(f, '{"v":1,"pid":4,"port":5000}');
    expect(await readGameInfo(f)).toEqual({ v: 1, pid: 4, port: 5000 });
  });
});
