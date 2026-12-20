import type { Engagement } from "@vaim-coach/contracts";
import { parseDoc } from "@vaim-coach/drills";
import { describe, expect, it } from "vitest";
import { momentOf } from "../src/viewer/moment.js";
import type { ViewerMatchData } from "../src/viewer/service.js";

// I stand still looking along +Y (UE); the enemy walks past 20 m ahead and dies at 13 s.
const row = (guid: number, time_ms: number, x: number, y: number, yaw: number) => ({ time_ms, character_net_guid: guid, pos_x: x, pos_y: y, pos_z: 100.3, yaw, pitch: 0 });
const movement = Array.from({ length: 1000 }, (_, i) => i * 20).flatMap((t) => [row(1, t, 0, 0, 90), row(2, t, t / 10, 2000, -90)]);
const data = {
  match: {
    match_id: "m", map: "Ascent",
    players: [{ subject: "me", character_net_guids: [1], agent: "Jett", team: "a" }, { subject: "foe", character_net_guids: [2], agent: "Sova", team: "b" }],
    rounds: [{ round: 0, start_ms: 0, end_ms: 20_000 }],
    movement, shots: [],
    damage: [{ time_ms: 13_000, victim_subject: "foe", damager_subject: "me", impact: null, bone: null, killed: true }],
    zones: [
      { kind: "smoke", size: 410, x: 100, y: 500, z: 0, yaw: 0, start_ms: 11_000, end_ms: 15_000 },
      { kind: "smoke", size: 410, x: 100, y: 500, z: 0, yaw: 0, start_ms: 1000, end_ms: 5000 },
    ],
  },
  meSubject: "me", eyeZ: 60, headZ: 60, engagements: [],
} as ViewerMatchData;
const fight = { id: "f", round: 0, enemyGuid: "2", weapon: "Vandal", firstSightMs: 12_000, endMs: 13_000 } as Engagement;

describe("momentOf", () => {
  it("starts 2 s before first sight where I stood and stops the enemy where it died", () => {
    const drill = momentOf(data, fight);
    if (!drill) throw new Error("no drill");
    expect(drill.item.name).toBe("AI · R1 0:12 Sova · Ascent");
    const doc = parseDoc(drill);
    expect(doc.playerSpawn).toEqual({ position: { x: 0, y: 0, z: 0 }, yaw: -1.571 });
    const frames = doc.actors[0]?.behaviors[0]?.["frames"] as number[];
    expect(frames.slice(0, 3)).toEqual([20, 0, -10]);
    expect(frames.at(-4)).toBeCloseTo(-13, 0);
    expect(doc.props).toHaveLength(1);
  });

  it("is null for an enemy that is not in the match", () => {
    expect(momentOf(data, { ...fight, enemyGuid: "9" })).toBeNull();
  });
});
