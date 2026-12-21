import { AimProfile, AimRound, BRIDGE_PROTOCOL, type AimTarget } from "@vaim-coach/contracts";
import { afterEach, describe, expect, it } from "vitest";
import { startCoachData, Operations, type CoachData } from "../src/api/index.js";
import { nullLogger } from "../src/api/log.js";
import { CoachController } from "../src/app/controller.js";
import { buildAimProfile, metricLine } from "../src/db/aim-profile.js";
import { CoachDb } from "../src/db/database.js";
import { fakeServices, tempPaths } from "./t5-helpers.js";

// Synthetic rounds, made up inline (no fixtures in git).
const target = (o: Partial<AimTarget> = {}): AimTarget => ({
  spawnAngleDeg: 15, reactionMs: 250, firstHitMs: 400, killMs: 600, stop: "on", stopErrDeg: 0.3, straightness: 0.9,
  shots: 2, hits: 1, missErrDeg: 0.8, onTarget: null, ...o,
});
function round(i: number, o: Partial<AimRound> = {}): AimRound {
  return AimRound.parse({
    code: "0123456789abcdef", name: "Gridshot", type: "basic", at: 1_766_000_000_000 + i * 60_000, durationMs: 60_000, source: "native",
    score: 1000, shots: 80, hits: 60, headshots: 20, kills: 50, accuracy: 0.75, firstShotHitRate: 0.62, avgKillMs: 600,
    overshootRatio: 0.3, undershootRatio: 0.1, movingShotRatio: 0.05, trackingOnTarget: null, trackingHead: null, targets: [target()], ...o,
  });
}

describe("buildAimProfile (pure)", () => {
  it("compares the recent half with the half before, with plain lines", () => {
    const rounds = [
      ...[0, 1, 2, 3].map((i) => round(i, { targets: [target({ reactionMs: 262 })], overshootRatio: 0.55 })),
      ...[4, 5, 6, 7].map((i) => round(i, { targets: [target({ reactionMs: 245 })], overshootRatio: 0.62 })),
    ];
    const p = buildAimProfile(rounds.reverse(), 50); // order does not matter
    expect(AimProfile.parse(p)).toEqual(p);
    expect(p).toMatchObject({ rounds: 8, detailed: 8, firstAt: rounds.at(-1)?.at, lastAt: rounds[0]?.at, drills: [{ code: "0123456789abcdef", rounds: 8 }] });
    const reaction = p.metrics.find((m) => m.metric === "reaction_ms");
    expect(reaction).toMatchObject({ value: 245, previous: 262, n: 8, trend: "better", line: "You react in 245 ms (was 262 ms)" });
    const over = p.metrics.find((m) => m.metric === "overshoot_share");
    expect(over).toMatchObject({ trend: "worse", line: "62% of your flicks stop past the target (was 55%)" });
    // overshoot is far past its reference → the top weakness, trained with micro flicks
    expect(p.weaknesses[0]).toMatchObject({ metric: "overshoot_share", template: "micro_flick" });
    expect(p.weaknesses[0]?.line).toContain("aim for under 35%");
    expect(buildAimProfile(rounds, 50)).toEqual(p); // deterministic
  });

  it("dead band: small changes are 'same'; few rounds have no trend and no weakness", () => {
    const steady = [0, 1, 2, 3].map((i) => round(i, { accuracy: i < 2 ? 0.75 : 0.76 }));
    expect(buildAimProfile(steady).metrics.find((m) => m.metric === "accuracy")?.trend).toBe("same");
    const few = buildAimProfile([round(0, { trackingOnTarget: 0.2 }), round(1, { trackingOnTarget: 0.2 })]);
    expect(few.metrics.find((m) => m.metric === "tracking_on_target")).toMatchObject({ previous: null, trend: null, n: 2 });
    expect(few.weaknesses).toEqual([]);
  });

  it("maps each weakness to its drill template and keeps at most 3", () => {
    const bad = [0, 1, 2, 3, 4, 5].map((i) =>
      round(i, { source: "record", targets: [], movingShotRatio: 0.5, trackingOnTarget: 0.2, firstShotHitRate: 0.2, avgKillMs: 1500, accuracy: 0.3 }),
    );
    const p = buildAimProfile(bad);
    expect(p.detailed).toBe(0);
    expect(p.weaknesses).toHaveLength(3);
    expect(p.weaknesses.map((w) => [w.metric, w.template])).toEqual([
      ["moving_shot_share", "counter_strafe"],
      ["kill_ms", "calibration_flicks"],
      ["first_shot_hit_rate", "micro_flick"],
    ]);
    expect(p.metrics.some((m) => m.metric === "reaction_ms")).toBe(false); // not measured without targets
    expect(buildAimProfile(bad.map((r) => ({ ...r, movingShotRatio: null, avgKillMs: null, firstShotHitRate: null, accuracy: null }))).weaknesses[0])
      .toMatchObject({ metric: "tracking_on_target", template: "tracking" });
  });

  it("only the newest N rounds count; empty history is an empty profile", () => {
    const rounds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => round(i));
    expect(buildAimProfile(rounds, 5)).toMatchObject({ rounds: 5, firstAt: rounds[5]?.at });
    expect(buildAimProfile([])).toEqual({ rounds: 0, detailed: 0, firstAt: null, lastAt: null, drills: [], metrics: [], weaknesses: [] });
    expect(metricLine("miss_err_deg", 1.42, null)).toBe("Your misses land 1.4° off the target");
  });
});

describe("aim rounds: DB, get_aim_profile, controller", () => {
  let t: ReturnType<typeof tempPaths>;
  let coach: CoachData | null = null;
  afterEach(async () => { await coach?.stop(); coach = null; t.cleanup(); });

  it("stores rounds idempotently; native replaces record, never the other way round", async () => {
    t = tempPaths();
    const db = await CoachDb.open(t.paths.db);
    try {
      expect(await db.lastAimRoundAt()).toBe(0);
      expect(await db.insertAimRounds([round(0, { source: "record", targets: [] }), round(1)])).toBe(2);
      expect(await db.insertAimRounds([round(0, { source: "record", targets: [] })])).toBe(0);
      expect(await db.insertAimRounds([round(0)])).toBe(1); // upgrade to native
      expect(await db.insertAimRounds([round(1, { source: "record", targets: [] })])).toBe(0);
      const list = await db.listAimRounds(10);
      expect(list.map((r) => [r.at, r.source])).toEqual([[round(0).at, "native"], [round(1).at, "native"]]);
      expect(await db.listAimRounds(1)).toEqual([round(1)]);
      expect(await db.lastAimRoundAt()).toBe(round(1).at);
    } finally {
      db.close();
    }
  });

  it("answers get_aim_profile from the DB (also read-only, as the MCP offline path)", async () => {
    t = tempPaths();
    coach = await startCoachData({ services: fakeServices().services, paths: t.paths, log: nullLogger });
    await coach.db.insertAimRounds([0, 1, 2, 3, 4, 5].map((i) => round(i, { overshootRatio: 0.7 })));
    const p = await coach.ops.call("get_aim_profile", {});
    expect(p).toMatchObject({ rounds: 6, weaknesses: [{ metric: "overshoot_share", template: "micro_flick" }] });
    expect((await coach.ops.call("get_aim_profile", { rounds: 5 })).rounds).toBe(5);
    await expect(coach.ops.call("get_aim_profile", { rounds: 1 })).rejects.toThrow();
    await coach.stop(); coach = null;
    const ro = await CoachDb.open(t.paths.db, { readOnly: true });
    try {
      expect((await new Operations(ro, fakeServices().services, t.paths, nullLogger).call("get_aim_profile", {})).rounds).toBe(6);
    } finally {
      ro.close();
    }
  });

  it("controller stores aimRound and asks the page once per load for the rounds it lacks", async () => {
    t = tempPaths();
    coach = await startCoachData({ services: fakeServices().services, paths: t.paths, log: nullLogger });
    await coach.db.insertAimRounds([round(3)]);
    const posted: unknown[] = [];
    const log = { info: () => undefined, warn: () => undefined, error: () => undefined };
    const c = new CoachController({
      channel: { attached: () => false, features: () => ({}), post: async (b: unknown) => (posted.push(b), 1), request: async () => { throw new Error("no"); }, onMessage: () => () => undefined },
      data: coach, services: {} as never, viewer: { close: () => undefined } as never, log,
    } as unknown as ConstructorParameters<typeof CoachController>[0]);
    const env = { v: BRIDGE_PROTOCOL, id: "p1" } as const;
    const features = { ...env, type: "features" as const, features: { roundHistory: { ok: true, detail: "" }, aimTelemetry: { ok: true, detail: "" } } };
    await c.handle(features);
    await c.handle(features);
    expect(posted).toEqual([{ type: "requestResults", since: round(3).at }]);
    await c.handle({ ...env, type: "hello", adapterVersion: "x", openVaimVersion: null, url: "http://localhost:8000/" });
    await c.handle(features);
    expect(posted).toHaveLength(2);
    await c.handle({ ...env, type: "aimRound", round: round(4) });
    expect((await coach.db.listAimRounds(10)).map((r) => r.at)).toEqual([round(3).at, round(4).at]);
  });
});
