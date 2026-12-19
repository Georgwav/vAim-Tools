// A fake openVaim page: the saved lobby DOM, storage snapshot and the game globals the hooks use
// (window.__aimDesktop.studio / .updates, __aimPlaylist, __aimLobby, __aimReleaseUpdates, __aimWatchPage).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";

// Saved openVaim 1.6.2 (26b770e) lobby DOM + storage (CLAUDE.md: fixtures/snapshots/openvaim/<version>/).
const here = join(dirname(fileURLToPath(import.meta.url)), "../../../../fixtures/snapshots/openvaim/1.6.2");
export const LOBBY_HTML = readFileSync(join(here, "lobby.html"), "utf8");
export const STORAGE = JSON.parse(readFileSync(join(here, "storage.json"), "utf8")) as {
  local: Record<string, unknown>; session: Record<string, unknown>;
};

export interface StudioEntry { code: string; name: string; note: string; mapId: string | null; type: string; updated: string; drill: Record<string, unknown> }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export function installGame(opts: { lobby?: boolean; storage?: boolean; globals?: boolean } = {}) {
  const { lobby = true, storage = true, globals = true } = opts;
  document.body.className = "";
  document.body.innerHTML = lobby ? LOBBY_HTML : "";
  localStorage.clear();
  sessionStorage.clear();
  if (storage) {
    for (const [k, v] of Object.entries(STORAGE.local)) localStorage.setItem(k, JSON.stringify(v));
    for (const [k, v] of Object.entries(STORAGE.session)) sessionStorage.setItem(k, JSON.stringify(v));
  }
  const w = window as Any;
  for (const k of ["__aimDesktop", "__aimPlaylist", "__aimLobby", "__aimReleaseUpdates", "__aimWatchPage", "__aimWorkshopRuns", "__coach", "__coachReceive"]) Reflect.deleteProperty(w, k);
  if (!globals) return null;

  const studio: StudioEntry[] = [
    { code: "1111111111111111", name: "My own drill", note: "", mapId: null, type: "basic", updated: "2026-12-01 10:00:00", drill: { name: "My own drill" } },
    { code: "2222222222222222", name: "AI · Micro flicks", note: "old", mapId: "ascent", type: "basic", updated: "2026-12-02 10:00:00", drill: { name: "AI · Micro flicks", note: "old" } },
  ];
  let nextCode = 0xa000;
  const saved: unknown[] = [];
  const updatesState = { status: "available", currentVersion: "1.6.2", release: { version: "1.6.3" }, supported: true, progress: 0, error: null };
  const live = { value: null as Any };
  const game = {
    studio, saved, updatesState, live,
    desktop: {
      studio: {
        list: vi.fn(async () => studio.map((e) => ({ ...e }))),
        get: vi.fn(async (code: string) => studio.find((e) => e.code === code)?.drill ?? null),
        save: vi.fn(async (payload: Any) => {
          if (!payload?.doc || payload.doc.schemaVersion !== 2 || !payload.doc.meta) throw new Error("The drill could not be turned into a game scene.");
          saved.push(payload);
          const old = payload.drill.code ? studio.find((e) => e.code === payload.drill.code) : undefined;
          const code = old ? old.code : (nextCode++).toString(16).padStart(16, "0");
          const entry: StudioEntry = { code, name: payload.drill.name, note: payload.drill.note, mapId: payload.doc.environment?.map ?? null, type: payload.type, updated: "now", drill: { ...payload.drill, code } };
          if (old) Object.assign(old, entry); else studio.unshift(entry);
          return { code, drill: entry.drill };
        }),
        remove: vi.fn(async (code: string) => { const i = studio.findIndex((e) => e.code === code); if (i >= 0) studio.splice(i, 1); }),
      },
      updates: {
        state: vi.fn(async () => ({ ...updatesState })),
        check: vi.fn(async () => ({ ...updatesState })),
        install: vi.fn(async () => ({ ...updatesState, status: "downloading" })),
        onState: vi.fn(() => () => {}),
      },
    },
    playlist: {
      open: vi.fn(),
      start: vi.fn((id: string) => { live.value = { pid: id }; }),
      get live() { return live.value; },
    },
    lobby: { ready: vi.fn(() => true), repaint: vi.fn() },
    releaseUpdates: { open: vi.fn() },
  };
  w.__aimDesktop = game.desktop;
  w.__aimPlaylist = game.playlist;
  w.__aimLobby = game.lobby;
  w.__aimReleaseUpdates = game.releaseUpdates;
  w.__aimWorkshopRuns = { pushRun: () => {} };
  return game;
}

export const sceneDoc = () => ({
  schemaVersion: 2,
  meta: { id: "ws-x", name: "x", seed: 1, createdAt: 0 },
  environment: { map: "ascent" }, blocks: [], playerSpawn: {}, spawners: [], actors: [], rules: { duration: 60 },
});

export const aiDrill = (name = "AI · Pre-aim Ascent A main") => ({
  item: { name, description: "Pre-aim the A main angles.", type: "basic" as const, mapId: "ascent", shareCode: "0123456789abcdef", sceneKey: "set-0123456789abcdef", sort: 100 },
  scene: { shareCode: "0123456789abcdef", doc: JSON.stringify(sceneDoc()), schemaVersion: 2 },
});
