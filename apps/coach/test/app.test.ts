import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_CONFIG, type PageToCoach } from "@vaim-coach/contracts";
import { afterEach, describe, expect, it } from "vitest";
import { createServices, loadConfig, loadIdentity, loadParserPack, saveIdentity, type PageChannel } from "../src/app/index.js";
import { resolvePaths } from "../src/db/paths.js";

const roots: string[] = [];
const tmpPaths = () => {
  const root = mkdtempSync(join(tmpdir(), "coach-app-"));
  roots.push(root);
  return resolvePaths({ VAIM_COACH_HOME: join(root, "VaimCoach"), VAIM_DEMOS_DIR: join(root, "Demos") });
};
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

describe("Coach settings files", () => {
  it("falls back to defaults and never throws on broken files", async () => {
    const p = tmpPaths();
    expect(await loadConfig(p)).toEqual(DEFAULT_CONFIG);
    expect(await loadIdentity(p)).toEqual({ meSubject: null });
    expect(await loadParserPack(p, undefined, {})).toBeNull();
    mkdirSync(p.home, { recursive: true });
    writeFileSync(p.config, "{ nope");
    writeFileSync(join(p.home, "identity.json"), '{"meSubject": 5}');
    const errors: string[] = [];
    const log = { info() {}, warn() {}, error: (m: string) => void errors.push(m) };
    expect(await loadConfig(p, log)).toEqual(DEFAULT_CONFIG);
    expect(await loadIdentity(p, log)).toEqual({ meSubject: null });
    expect(errors).toHaveLength(2);
  });

  it("round-trips the PUUID and resolves ./ paths in the parser pack", async () => {
    const p = tmpPaths();
    await saveIdentity(p, { meSubject: "puuid-0000-1111" });
    expect((await loadIdentity(p)).meSubject).toBe("puuid-0000-1111");
    mkdirSync(join(p.home, "parser"), { recursive: true });
    writeFileSync(
      join(p.home, "parser", "pack.json"),
      JSON.stringify({ vrfkit_exe: "./vrfkit.exe", vrfkit_sha256: "a".repeat(64), python_exe: "python", tools_dir: "./tools" }),
    );
    const pack = await loadParserPack(p, undefined, {});
    expect(pack?.vrfkit_exe).toBe(join(p.home, "parser", "vrfkit.exe"));
    expect(pack?.tools_dir).toBe(join(p.home, "parser", "tools"));
    expect(pack?.python_exe).toBe("python");
  });
});

describe("Coach services", () => {
  const channel = (features: Record<string, { ok: boolean; detail: string }>, attached = true): PageChannel => ({
    attached: () => attached,
    features: () => features,
    request: async () => ({ v: 1, id: "x", type: "ack", ok: true, error: null }) as Extract<PageToCoach, { type: "ack" }>,
    post: async () => 1,
    onMessage: () => () => {},
  });
  const svc = (c: PageChannel) => createServices({ channel: c, config: () => DEFAULT_CONFIG, analyze: async () => {}, db: () => null });

  it("degrades with UnavailableError when openVaim is detached or a probe failed", async () => {
    await expect(svc(channel({}, false)).startPlaylist("abcd1234")).rejects.toMatchObject({ name: "UnavailableError" });
    await expect(svc(channel({ playlistStart: { ok: false, detail: "missing" } })).startPlaylist("abcd1234")).rejects.toThrow(/playlistStart is unavailable: missing/);
  });

  it("refuses to write anything that is not ours before it reaches the page", async () => {
    const s = svc(channel({ playlistsWrite: { ok: true, detail: "ok" } }));
    await expect(s.writePlaylist({ id: "pl-1", name: "My playlist", items: [{ code: "abcd1234", rounds: 1 }], opts: {} } as never)).rejects.toThrow();
  });
});
