import { describe, expect, it } from "vitest";
import { findOpenVaim, parseRegistryCandidates } from "../findOpenVaim.js";
import { vanillaRequested, type KillSwitchDeps } from "../killSwitch.js";
import { parseCimJson, toOpenVaimProcesses } from "../processes.js";
import { trayMenuTemplate, trayModel } from "../tray.js";
import { trayIconDataUrl } from "../trayIcon.js";
import { freeLocalPort } from "../ports.js";

const REG = `
HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\1234-openvaim
    DisplayName    REG_SZ    openVaim 1.6.2
    DisplayIcon    REG_SZ    "D:\\Games\\openVaim\\openVaim.exe",0
    InstallLocation    REG_SZ    E:\\oV
End of search: 3 match(es) found.
`;

describe("findOpenVaim", () => {
  it("parses registry DisplayIcon and InstallLocation", () => {
    expect(parseRegistryCandidates(REG)).toEqual(["D:\\Games\\openVaim\\openVaim.exe", "E:\\oV\\openVaim.exe"]);
  });

  const deps = (existing: string[]) => ({
    env: { LOCALAPPDATA: "C:\\Users\\g\\AppData\\Local" },
    exists: async (p: string) => existing.includes(p),
    regQuery: async () => REG,
  });

  it("prefers the configured path", async () => {
    const r = await findOpenVaim({ configuredPath: "X:\\o.exe" }, deps(["X:\\o.exe", "E:\\oV\\openVaim.exe"]));
    expect(r).toEqual({ exePath: "X:\\o.exe", foundBy: "config" });
  });
  it("falls back to the default per-user install", async () => {
    const p = "C:\\Users\\g\\AppData\\Local\\Programs\\openVaim\\openVaim.exe";
    expect(await findOpenVaim({ configuredPath: "X:\\gone.exe" }, deps([p]))).toEqual({ exePath: p, foundBy: "default" });
  });
  it("then the registry, then null", async () => {
    expect(await findOpenVaim({}, deps(["E:\\oV\\openVaim.exe"]))).toEqual({
      exePath: "E:\\oV\\openVaim.exe",
      foundBy: "registry",
    });
    expect(await findOpenVaim({}, deps([]))).toBeNull();
  });
});

describe("kill switch", () => {
  const d = (o: Partial<KillSwitchDeps>): KillSwitchDeps => ({
    argv: [],
    env: {},
    platform: "win32",
    readModifierKeys: async () => 0,
    ...o,
  });
  it("detects Shift from WinForms ModifierKeys", async () => {
    expect(await vanillaRequested(d({ readModifierKeys: async () => 0x10000 }))).toBe("shift");
    expect(await vanillaRequested(d({ readModifierKeys: async () => 0x20000 }))).toBeNull(); // Ctrl only
    expect(await vanillaRequested(d({ readModifierKeys: async () => null }))).toBeNull();
  });
  it("honours --vanilla and VAIM_COACH_VANILLA", async () => {
    expect(await vanillaRequested(d({ argv: ["coach", "--vanilla"] }))).toBe("flag");
    expect(await vanillaRequested(d({ env: { VAIM_COACH_VANILLA: "1" } }))).toBe("env");
  });
});

describe("process parsing", () => {
  it("keeps main processes and reads our port", () => {
    const rows = parseCimJson(
      JSON.stringify([
        { ProcessId: 10, Name: "openVaim.exe", CommandLine: '"C:\\o\\openVaim.exe" --remote-debugging-port=51234' },
        { ProcessId: 11, Name: "openVaim.exe", CommandLine: '"C:\\o\\openVaim.exe" --type=renderer --foo' },
        { ProcessId: 12, Name: "openVaim.exe", CommandLine: '"C:\\o\\openVaim.exe"' },
        { ProcessId: 13, Name: "other.exe", CommandLine: "x" },
      ]),
    );
    expect(toOpenVaimProcesses(rows, "openVaim.exe")).toEqual([
      { pid: 10, commandLine: '"C:\\o\\openVaim.exe" --remote-debugging-port=51234', hooked: true, port: 51234 },
      { pid: 12, commandLine: '"C:\\o\\openVaim.exe"', hooked: false },
    ]);
  });
  it("handles the single-object and empty forms of ConvertTo-Json", () => {
    expect(parseCimJson('{"ProcessId":5,"Name":"openVaim.exe","CommandLine":null}')).toHaveLength(1);
    expect(parseCimJson("")).toEqual([]);
  });
});

describe("tray", () => {
  it("shows health and the failing features", () => {
    const m = trayModel(
      {
        launcher: { kind: "attached", pid: 1, port: 2 },
        injected: true,
        features: { lobbyButton: { ok: true, detail: "" }, updaterTrigger: { ok: false, detail: "missing" } },
      },
      { exeFound: true },
    );
    expect(m.health).toBe("yellow");
    expect(m.items.map((i) => i.label)).toContain("Off: updaterTrigger");
    expect(m.items.find((i) => i.id === "restart")?.enabled).toBe(false);
    const quit = () => {};
    const claude = () => {};
    const t = trayMenuTemplate(m, { restart() {}, locate() {}, claude, quit });
    expect(t.at(-1)).toMatchObject({ label: "Quit Coach", click: quit });
    expect(t.find((e) => "label" in e && e.label === "Connect to Claude")).toMatchObject({ enabled: true, click: claude });
    expect(t.filter((e) => "type" in e)).toHaveLength(3);
  });
  it("offers a hooked restart when openVaim runs without Coach", () => {
    const m = trayModel({ launcher: { kind: "unhooked-running", pid: 1 }, injected: false, features: {} }, { exeFound: true });
    expect(m.health).toBe("red");
    expect(m.items.find((i) => i.id === "restart")).toMatchObject({ label: "Restart openVaim with Coach", enabled: true });
  });
  it("renders a valid PNG icon", () => {
    const b = Buffer.from(trayIconDataUrl("green").split(",")[1] ?? "", "base64");
    expect(b.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(b.readUInt32BE(16)).toBe(16);
  });
});

it("picks distinct free local ports", async () => {
  const ports = await Promise.all([freeLocalPort(), freeLocalPort(), freeLocalPort()]);
  for (const p of ports) expect(p).toBeGreaterThan(1024);
});
