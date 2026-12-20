import { describe, expect, it } from "vitest";
import { checkGenerated, momentDrill, parseDoc, type MomentInput } from "../src/index.js";

const input: MomentInput = {
  map: "Corrode",
  when: "R26 0:37",
  me: { at: { x: 1.234, y: 0, z: -5 }, yaw: -1.5 },
  weapon: "Phantom",
  enemy: { agent: "KAY/O", path: [{ x: 10, y: 1, z: 2 }, { x: 10.1, y: 1, z: 2 }] },
  smokes: [{ x: 4, y: 0, z: 4 }],
  now: new Date("2026-01-01T00:00:00Z"),
};

describe("momentDrill", () => {
  it("replays the enemy's walk on the real map from where I stood", () => {
    const d = momentDrill(input);
    expect(checkGenerated(d)).toEqual({ ok: true, errors: [] });
    if (!d) return;
    expect(d.item).toMatchObject({ name: "AI · R26 0:37 KAY/O · Corrode", mapId: "rook", type: "hold" });
    const doc = parseDoc(d);
    expect(doc.playerSpawn).toEqual({ position: { x: 1.23, y: 0, z: -5 }, yaw: -1.5 });
    expect(doc.rules.weapon).toBe("phantom");
    expect(doc.actors[0]?.body).toMatchObject({ look: "kayo" });
    expect(doc.actors[0]?.behaviors[0]).toMatchObject({ kind: "replay", hz: 30, frames: [10, 1, 2, 0, 0, 0, 10.1, 1, 2, 0, 0, 0] });
    expect(doc.props).toHaveLength(1);
  });

  it("has a stand-in for agents and guns openVaim lacks, and gives up without a map or enemy", () => {
    const d = momentDrill({ ...input, weapon: null, enemy: { ...input.enemy, agent: "Hush" }, smokes: [] });
    if (!d) throw new Error("no drill");
    expect(parseDoc(d).actors[0]?.body).toMatchObject({ look: "bot" });
    expect(parseDoc(d).rules.weapon).toBe("vandal");
    expect(parseDoc(d).props).toBeUndefined();
    expect(momentDrill({ ...input, map: "Nowhere" })).toBeNull();
    expect(momentDrill({ ...input, enemy: { agent: null, path: [] } })).toBeNull();
  });
});
