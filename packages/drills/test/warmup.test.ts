import { describe, expect, it } from "vitest";
import { AiPlaylist } from "@vaim-coach/contracts";
import { buildWarmup, checkGenerated, makePlaylist } from "../src/index.js";
import { CATALOG, NOW, report } from "./helpers.js";

describe("warmup", () => {
  it("default order: calibration → pre-aim → holds → anti-flash", () => {
    const w = buildWarmup({ catalog: CATALOG, now: NOW });
    expect(w.blocks.map((b) => b.template)).toEqual(["calibration_flicks", "pre_aim_map", "hold_swing", "anti_flash"]);
    expect(AiPlaylist.safeParse(w.playlist).success).toBe(true);
    expect(w.playlist.name).toBe("AI · Warmup");
  });

  it("orders blocks after calibration by current weaknesses", () => {
    const w = buildWarmup({ catalog: CATALOG, now: NOW, report: report([["t_first_dmg", 3]]), maps: ["Haven", "Ascent"] });
    expect(w.blocks.map((b) => b.template)).toEqual(["calibration_flicks", "hold_swing", "pre_aim_map", "anti_flash"]);
    expect(w.blocks[1]?.rounds).toBe(2);
    // One pre-aim per map played today, from the lobby; the map's own anti-flash hold.
    expect(w.blocks[2]?.choices.map((c) => c.kind === "existing" && c.ref.mapId)).toEqual(["triad", "ascent"]);
    expect(w.blocks[3]?.choices[0]).toMatchObject({ kind: "existing", ref: { type: "flash" } });
  });

  it("focus goes right after calibration, even a template outside the four", () => {
    const w = buildWarmup({ catalog: CATALOG, now: NOW, focus: "moving_shot_share" });
    expect(w.blocks.map((b) => b.template)).toEqual(["calibration_flicks", "counter_strafe", "pre_aim_map", "hold_swing", "anti_flash"]);
  });

  it("every step resolves to a lobby drill or a generated drill that validates", () => {
    const w = buildWarmup({ catalog: CATALOG, now: NOW, maps: ["Pearl"] });
    const known = new Set([...CATALOG.map((d) => d.code), ...w.drills.map((d) => d.item.shareCode)]);
    for (const s of w.playlist.items) expect(known.has(s.code)).toBe(true);
    for (const d of w.drills) expect(checkGenerated(d).ok).toBe(true);
  });

  it("makePlaylist prefixes once and caps at 40 characters", () => {
    const p = makePlaylist("AI · " + "x".repeat(60), [{ code: "aaaa000000000001", rounds: 1 }], NOW);
    expect(p.name.startsWith("AI · x")).toBe(true);
    expect(p.name.length).toBe(40);
  });
});
