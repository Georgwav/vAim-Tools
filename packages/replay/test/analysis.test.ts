import { DEFAULT_CONFIG, Engagement, WeaknessReport, estimateTokens } from "@vaim-coach/contracts";
import { describe, expect, it } from "vitest";
import { analyzeMatch } from "../src/analyze.js";
import { calibrate } from "../src/calibration.js";
import { resolveIdentity } from "../src/identity.js";
import { buildTracks } from "../src/tracks.js";
import { E1, E2, EYE_Z, HEAD_Z, MATE, ME, standardMatch } from "./synth.js";

function run() {
  const r = analyzeMatch({ match: standardMatch(), meSubject: ME, now: 1 });
  if (r.status !== "ok") throw new Error(r.status);
  return r;
}

function nth(i: number) {
  const e = run().engagements[i];
  if (!e) throw new Error(`no engagement ${i}`);
  return e;
}

describe("identity", () => {
  it("infers teams from the damage graph", () => {
    const id = resolveIdentity(standardMatch(), ME);
    expect(id.ok).toBe(true);
    if (!id.ok) return;
    expect([...id.enemies].sort()).toEqual([E1, E2].sort());
    expect([...id.teammates]).toEqual([MATE]);
  });

  it("asks for me when it is missing or not in the match", () => {
    const a = analyzeMatch({ match: standardMatch(), meSubject: null });
    expect(a.status).toBe("identity_unresolved");
    const b = analyzeMatch({ match: standardMatch(), meSubject: "someone-else" });
    expect(b).toMatchObject({ status: "identity_unresolved", reason: "me_not_in_match" });
    if (b.status === "identity_unresolved") expect(b.candidates).toHaveLength(4);
  });
});

describe("calibration", () => {
  it("measures eye and head offsets from damage events", () => {
    const m = standardMatch();
    const c = calibrate(m, buildTracks(m), ME);
    expect(c.source).toBe("data");
    expect(c.eye_z).toBeCloseTo(EYE_Z, 5);
    expect(c.head_z_standing).toBeCloseTo(HEAD_Z, 5);
  });

  it("falls back to defaults with too few samples", () => {
    const m = { ...standardMatch(), damage: [] };
    expect(calibrate(m, buildTracks(m), ME).source).toBe("default");
  });
});

describe("engagements", () => {
  it("finds one engagement per scripted duel, all contract-valid", () => {
    const { engagements } = run();
    for (const e of engagements) Engagement.parse(e);
    expect(engagements.map((e) => [e.round, e.enemyAgent, e.outcome])).toEqual([
      [1, "Jett", "won"],
      [2, "Reyna", "traded"],
      [3, "Jett", "lost"],
    ]);
  });

  it("R1 known kill: target right of view → crosshair LEFT (yaw_err > 0), overshoot, headshot", () => {
    const e = nth(0);
    expect(e.firstSightMs).toBe(1008); // first 16 ms tick after the 1000 ms peek
    expect(e.metrics.xhair_yaw_err).toBeGreaterThan(0);
    expect(e.metrics.xhair_yaw_err).toBeCloseTo(5.71 - (8 / 200) * 9.71, 1);
    expect(e.metrics.overshoot).toBeGreaterThan(3);
    expect(e.metrics.flick_err).toBeLessThan(0.5);
    expect(e.metrics.t_first_shot).toBe(1300 - 1008);
    expect(e.metrics.t_first_dmg).toBe(1310 - 1008);
    expect(e.firstBullet).toBe("head");
    expect(e.weapon).toBe("Vandal");
    expect(e.replayMs).toBe(1008);
  });

  it("R2: slow first shot, traded within the trade window", () => {
    const e = nth(1);
    expect(e.firstSightMs).toBe(2000);
    expect(e.metrics.xhair_yaw_err).toBeCloseTo(10, 1);
    expect(e.metrics.t_first_shot).toBe(600);
    expect(e.metrics.t_first_dmg).toBeNull();
    expect(e.firstBullet).toBe("miss");
    expect(e.replayMs).toBe(22_000);
  });

  it("R3: all shots on the move, leg hit", () => {
    const e = nth(2);
    expect(e.metrics.moving_shot_share).toBe(1);
    expect(e.firstBullet).toBe("miss"); // the leg hit belongs to the 4th shot
    expect(e.outcome).toBe("lost");
  });

  it("an enemy in the cone with no shot or damage within 3 s is not an engagement", () => {
    const m = standardMatch();
    m.damage = m.damage.filter((d) => d.time_ms < 20_000 || d.time_ms >= 40_000);
    m.shots = m.shots.filter((s) => s.time_ms < 20_000 || s.time_ms >= 40_000);
    const r = analyzeMatch({ match: m, meSubject: ME });
    if (r.status !== "ok") throw new Error();
    expect(r.engagements.map((e) => e.round)).toEqual([1, 3]);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()));
  });
});

describe("report", () => {
  it("is contract-valid, ≤ 600 tokens, with template lines", () => {
    const { report, clips } = run();
    WeaknessReport.parse(report);
    expect(estimateTokens(report)).toBeLessThanOrEqual(DEFAULT_CONFIG.report.maxTokens);
    expect(report.clips.length).toBeGreaterThan(0);
    expect(new Set(report.clips.map((c) => c.dominant)).size).toBe(report.clips.length);
    for (const c of report.clips) expect(c.line).toMatch(/^R\d+ \d+:\d{2} · .+ · (won|lost|traded|disengaged)$/);
    expect(clips.map((c) => c.rank)).toEqual(report.clips.map((_, i) => i + 1));
    expect(report.bias.text).toMatch(/left/);
  });

  it("a full 3-clip report with long agent names stays under budget", () => {
    const m = standardMatch();
    for (const p of m.players) p.agent = "Brimstone-Brimstone";
    const r = analyzeMatch({ match: m, meSubject: ME, meta: { mode: "Competitive", score: "13-11", playedAt: 1_766_000_000_000 } });
    if (r.status !== "ok") throw new Error();
    expect(estimateTokens(r.report)).toBeLessThanOrEqual(600);
  });
});
