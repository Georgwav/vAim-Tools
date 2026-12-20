// Drills. openVaim's Creator saves drills through the preload bridge window.__aimDesktop.studio
// (IPC aim:studio:list / get / save / remove -> app/studio-store.js, files in <profile>/studio-drills).
// openVaim's main process merges them into the VALORANT Training list when the lobby page loads, so a new drill
// shows after the lobby reloads. save({ drill, doc, type }) needs doc.schemaVersion === 2 and doc.meta; the lobby
// entry is named after drill.name; drill.code = an existing code keeps that drill (update), else a new random
// 16-hex code is made (the scenario's own shareCode is not kept). list() -> [{ code, name, note, mapId, type, updated, drill }].
// CLAUDE.md rule 7: we only create, change or delete drills whose name starts with "AI · ".
import type { AiDrill, DrillRef } from "@vaim-coach/contracts";
import type { Hook } from "./types.js";
import { guard, ok, fail, win, isFn } from "./types.js";
import { adapterError } from "../errors.js";
import { isOurs } from "../naming.js";

const NAME_MAX = 60; // studio-store.js cuts names at 60
const DESC_MAX = 300; // and descriptions at 300
const CODE_RE = /^[0-9a-f]{16}$/;
const MAX_DOC_BYTES = 4 * 1024 * 1024;
const REF_TYPES = new Set(["basic", "flash", "hold"]);

let stale = false;
/** true once a drill was written: the lobby keeps its old list until the page loads again. */
export const lobbyStale = (): boolean => stale;
export const lobbyFresh = (): void => void (stale = false);

type Entry = { code: string; name: string; note?: string; mapId?: string | null; type?: string };
interface StudioApi {
  list(): Promise<unknown>;
  get(code: string): Promise<unknown>;
  save(payload: unknown): Promise<{ code?: unknown } | null>;
  remove(code: string): Promise<unknown>;
}

function studio(): StudioApi {
  const api = win().__aimDesktop?.studio;
  if (!api || !["list", "get", "save", "remove"].every((k) => isFn(api[k]))) throw adapterError("openVaim Creator bridge missing");
  return api as StudioApi;
}

const isEntry = (e: unknown): e is Entry => !!e && typeof e === "object" && typeof (e as Entry).code === "string" && typeof (e as Entry).name === "string";

async function entries(api: StudioApi): Promise<Entry[]> {
  const list = await api.list();
  return Array.isArray(list) ? list.filter(isEntry) : [];
}

export async function listDrills(): Promise<DrillRef[]> {
  return (await entries(studio())).filter((e) => /^[\w-]{4,40}$/.test(e.code)).map((e) => ({
    code: e.code, name: e.name,
    type: e.type && REF_TYPES.has(e.type) ? (e.type as DrillRef["type"]) : null,
    mapId: e.mapId ?? null, ai: isOurs(e.name),
  }));
}

function sceneDoc(drill: AiDrill): Record<string, unknown> {
  const raw = drill.scene.doc;
  let doc: unknown;
  try { doc = typeof raw === "string" ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw)); } catch { throw adapterError("scene.doc is not valid JSON"); }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) throw adapterError("scene.doc must be an object");
  const d = doc as Record<string, unknown>;
  if (d.schemaVersion !== 2) throw adapterError("scene.doc.schemaVersion must be 2");
  if (!d.meta || typeof d.meta !== "object") throw adapterError("scene.doc.meta missing");
  if (JSON.stringify(d).length > MAX_DOC_BYTES) throw adapterError("scene.doc too big");
  return d;
}

/**
 * Creates our drill, or updates the one of ours with the same name.
 * Returns openVaim's code (use it to delete), the replaced Creator drill (for undo) and reloadNeeded.
 */
export async function writeDrill(drill: AiDrill): Promise<{ code: string; created: boolean; before: unknown; reloadNeeded: true }> {
  const name = drill.item.name;
  if (!isOurs(name)) throw adapterError("drill name must start with the AI prefix");
  if (name.length > NAME_MAX) throw adapterError(`drill name longer than ${NAME_MAX} characters`);
  const doc = sceneDoc(drill);
  const api = studio();
  const same = (await entries(api)).filter((e) => e.name === name);
  if (same.some((e) => !isOurs(e.name))) throw adapterError("refused: name taken by a player drill");
  const old = same[0];
  const before = old ? await api.get(old.code) : null;
  const studioDrill = { name, note: drill.item.description.slice(0, DESC_MAX), ...(old ? { code: old.code } : {}) };
  const out = await api.save({ drill: studioDrill, doc, type: drill.item.type });
  if (!out || typeof out.code !== "string" || !CODE_RE.test(out.code)) throw adapterError("openVaim did not return a drill code");
  stale = true;
  return { code: out.code, created: !old, before, reloadNeeded: true };
}

/** Deletes one of our drills by openVaim code. Returns its Creator drill (for undo). */
export async function deleteDrill(code: string): Promise<{ before: unknown; reloadNeeded: true }> {
  if (!CODE_RE.test(code)) throw adapterError("bad drill code");
  const api = studio();
  const old = (await entries(api)).find((e) => e.code === code);
  if (!old) throw adapterError(`drill ${code} not found`);
  if (!isOurs(old.name)) throw adapterError("refused: that drill belongs to the player");
  const before = await api.get(code);
  await api.remove(code);
  return { before, reloadNeeded: true };
}

export const drillsRead: Hook = {
  feature: "drillsRead",
  probe: () => guard(() => {
    const api = win().__aimDesktop?.studio;
    return api && isFn(api.list) ? ok("Creator drill list available") : fail("__aimDesktop.studio.list missing");
  }),
};

export const drillsWrite: Hook = {
  feature: "drillsWrite",
  probe: () => guard(() => {
    const api = win().__aimDesktop?.studio;
    if (!api) return fail("__aimDesktop.studio missing");
    const missing = ["list", "get", "save", "remove"].filter((k) => !isFn(api[k]));
    return missing.length ? fail(`__aimDesktop.studio missing ${missing.join(", ")}`) : ok("Creator save/remove available");
  }),
};
