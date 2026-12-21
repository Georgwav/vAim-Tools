import { describe, expect, it } from "vitest";
import { AiDrill, DrillTemplate } from "@vaim-coach/contracts";
import { checkGenerated, checkScenarioFiles, fileNameFor, generateDrill, parseDoc, severityFromZ } from "../src/index.js";
import { NOW } from "./helpers.js";

const all = DrillTemplate.options.map((t) => generateDrill(t, {}, NOW));

describe("templates", () => {
  it.each(DrillTemplate.options)("%s is a valid AI drill", (t) => {
    const d = generateDrill(t, { severity: 0.8, yawBiasDeg: 4 }, NOW);
    expect(AiDrill.safeParse(d).success).toBe(true);
    expect(d.item.name.startsWith("AI · ")).toBe(true);
    expect(checkGenerated(d)).toEqual({ ok: true, errors: [] });
  });

  it("passes the build-scenarios --check rules as one folder", () => {
    const files = all.map((d) => ({ file: fileNameFor(d.item.name), data: JSON.parse(JSON.stringify(d)) }));
    expect(checkScenarioFiles(files)).toEqual({ ok: true, errors: [] });
  });

  it("is deterministic and idempotent by name", () => {
    expect(generateDrill("micro_flick", { severity: 0.3 }, NOW)).toEqual(generateDrill("micro_flick", { severity: 0.3 }, NOW));
    // Re-generating with other params keeps the code, so it replaces the old copy.
    expect(generateDrill("micro_flick", { severity: 0.9 }, NOW).item.shareCode).toBe(generateDrill("micro_flick", {}, NOW).item.shareCode);
  });

  it("severity tightens the drill", () => {
    const r = (s: number) => Number(parseDoc(generateDrill("micro_flick", { severity: s }, NOW)).actors[0]?.body.radius);
    expect(r(1)).toBeLessThan(r(0));
    const quiet = (s: number) => parseDoc(generateDrill("hold_swing", { severity: s }, NOW)).dispatchers?.[0]?.interval[1] ?? 0;
    expect(quiet(1)).toBeGreaterThan(quiet(0));
  });

  it("aim bias moves targets to the side you miss", () => {
    // yaw > 0 = crosshair sat left of the target, so targets lean right (+x).
    const x = (yaw: number) => parseDoc(generateDrill("pre_aim_map", { yawBiasDeg: yaw }, NOW)).spawners[0]?.position.x;
    expect(x(5)).toBeGreaterThan(0);
    expect(x(-5)).toBeLessThan(0);
    expect(generateDrill("pre_aim_map", { pitchBiasDeg: 2 }, NOW).item.description).toContain("2.0° low");
  });

  it("tracking is a tracking-scored strafing bot, faster when severe", () => {
    const doc = (s: number) => parseDoc(generateDrill("tracking", { severity: s }, NOW));
    expect(doc(0.5).rules).toMatchObject({ scoring: "tracking", targetsInvincible: true, trackNoFire: true });
    const speed = (s: number) => (doc(s).actors[0]?.behaviors[0] as { kind: string; speed: number[] });
    expect(speed(0).kind).toBe("strafe");
    expect(speed(1).speed[0]).toBeGreaterThan(speed(0).speed[0] ?? 0);
  });

  it("rejects bad params (MCP input is untrusted)", () => {
    expect(() => generateDrill("micro_flick", { severity: 3 }, NOW)).toThrow();
    expect(() => generateDrill("micro_flick", { evil: 1 } as never, NOW)).toThrow();
  });

  it("severityFromZ maps z 1..4 to 0..1", () => {
    expect([0, 1, 2.5, 4, 9].map(severityFromZ)).toEqual([0, 0, 0.5, 1, 1]);
  });
});
