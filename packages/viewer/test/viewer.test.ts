import { describe, expect, it } from "vitest";
import type { ClipTrack, MinimapTransform, RoundTrack } from "@vaim-coach/contracts";
import { Playback, TrackIndex, errorText, fitTransform, fmtTime, keyAction, rayError, timelineTime, layout, worldToMap, buildScene } from "../src/index.js";

const track = (over: Partial<RoundTrack> = {}): RoundTrack => ({
  matchId: "m",
  map: null,
  round: 3,
  durationMs: 10_000,
  players: [
    { guid: "me", agent: "Jett", team: "ally", isMe: true },
    { guid: "en", agent: "Omen", team: "enemy", isMe: false },
  ],
  samples: [
    { t: 0, guid: "me", pos: [0, 0, 0], yaw: 350, pitch: 0, alive: true },
    { t: 100, guid: "me", pos: [100, 0, 0], yaw: 10, pitch: 0, alive: true },
    { t: 1000, guid: "me", pos: [100, 0, 0], yaw: 10, pitch: 0, alive: true },
    { t: 0, guid: "en", pos: [1000, 100, 0], yaw: 180, pitch: 0, alive: true },
    { t: 400, guid: "en", pos: [1000, 100, 0], yaw: 180, pitch: 0, alive: true },
    { t: 600, guid: "en", pos: [1000, 100, 0], yaw: 180, pitch: 0, alive: true },
    { t: 2000, guid: "en", pos: [1000, 100, 0], yaw: 180, pitch: 0, alive: false },
  ],
  events: [],
  ticks: [{ engagementId: "e", clipId: "c", t: 500, endT: 1500, top: true }],
  ...over,
});

const clipTrack = (id: string, fromT: number, toT: number): ClipTrack => ({
  clip: { id, round: 3, t_round: "0:01", t_replay_ms: 90_500, enemy_agent: "Omen", weapon: null, dominant: "flick_err", value: 5, z: 1, outcome: "lost", line: `line ${id}` },
  track: track(),
  rays: [{ t: 500, eye: [0, 0, 140], aimDir: [1, 0, 0], enemyHead: [1000, 100, 150] }],
  loop: { fromT, toT },
});

describe("minimap", () => {
  it("maps world → minimap with valorant-api's swapped axes", () => {
    const t: MinimapTransform = { mapId: "x", xMultiplier: 2, yMultiplier: 3, xScalarToAdd: 0.1, yScalarToAdd: 0.2, imageUrl: null };
    expect(worldToMap(t, [10, 20, 0])).toEqual({ x: 20 * 2 + 0.1, y: 10 * 3 + 0.2 });
  });

  it("fitTransform keeps every sample inside the square", () => {
    const tf = fitTransform(track().samples);
    for (const s of track().samples) {
      const p = worldToMap(tf, s.pos);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
    expect(() => fitTransform([])).not.toThrow();
  });
});

describe("TrackIndex", () => {
  it("interpolates position and yaw the short way round", () => {
    const idx = new TrackIndex(track());
    const p = idx.poseAt("me", 50);
    expect(p?.pos[0]).toBeCloseTo(50);
    expect(p?.yaw).toBeCloseTo(0);
  });

  it("returns null across long gaps and outside the track", () => {
    const idx = new TrackIndex(track());
    expect(idx.poseAt("me", 600)).toBeNull(); // 100 → 1000 gap
    expect(idx.poseAt("me", -1)).toBeNull();
    expect(idx.poseAt("nobody", 0)).toBeNull();
    expect(idx.poseAt("me", 1100)).not.toBeNull();
    expect(idx.poseAt("me", 5000)).toBeNull();
  });

  it("finds the nearest ray within tolerance", () => {
    const idx = new TrackIndex(track(), clipTrack("c", 0, 1).rays);
    expect(idx.raysAt(540)?.t).toBe(500);
    expect(idx.raysAt(900)).toBeNull();
  });

  it("ray error signs: target right = LEFT, target up = LOW (§6)", () => {
    const e = rayError({ t: 0, eye: [0, 0, 0], aimDir: [1, 0, 0], enemyHead: [100, 10, 10] });
    expect(e.yaw).toBeGreaterThan(0);
    expect(e.pitch).toBeGreaterThan(0);
    expect(errorText(e.yaw, e.pitch)).toMatch(/left · .*low/);
    expect(errorText(-3, -2)).toBe("3° right · 2° high");
  });
});

describe("Playback", () => {
  const clips = [clipTrack("a", 0, 2000), clipTrack("b", 3000, 5000), clipTrack("c", 6000, 9000)];

  it("starts at the requested clip's loop start", () => {
    const pb = new Playback(clips, { startClipId: "b" });
    expect(pb.clip.clip.id).toBe("b");
    expect(pb.t).toBe(3000);
    expect(new Playback(clips, { startClipId: "zz" }).clip.clip.id).toBe("a");
    expect(() => new Playback([])).toThrow();
  });

  it("J/K move between clips and stop at the ends", () => {
    const pb = new Playback(clips);
    pb.prev();
    expect(pb.clipIndex).toBe(0);
    pb.next();
    pb.next();
    pb.next();
    expect(pb.clip.clip.id).toBe("c");
    expect(pb.t).toBe(6000);
    expect(pb.jumpTo("a")).toBe(true);
    expect(pb.jumpTo("zz")).toBe(false);
  });

  it("speed scales time; only configured speeds are allowed", () => {
    const pb = new Playback(clips, { speeds: [1, 0.25, 0.5] });
    expect(pb.speeds).toEqual([0.25, 0.5, 1]);
    pb.setSpeed(0.25);
    pb.advance(400);
    expect(pb.t).toBe(100);
    pb.setSpeed(3);
    expect(pb.speed).toBe(0.25);
  });

  it("loops inside the window, and without loop stops at the round end", () => {
    const pb = new Playback(clips, { startClipId: "b" });
    pb.advance(2500);
    expect(pb.t).toBe(3500);
    pb.toggleLoop();
    pb.advance(20_000);
    expect(pb.t).toBe(10_000);
    expect(pb.playing).toBe(false);
    pb.toggle();
    expect(pb.playing).toBe(true);
    expect(pb.t).toBe(3000);
  });

  it("pause freezes the clock; seek clamps", () => {
    const pb = new Playback(clips);
    pb.toggle();
    pb.advance(1000);
    expect(pb.t).toBe(0);
    pb.seek(-5);
    expect(pb.t).toBe(0);
    pb.seek(99_999);
    expect(pb.t).toBe(10_000);
  });
});

describe("keys + scene + layout", () => {
  it("maps J/K/Space/L/1-3/arrows", () => {
    expect(keyAction("j")).toEqual({ kind: "prev" });
    expect(keyAction("K")).toEqual({ kind: "next" });
    expect(keyAction(" ")).toEqual({ kind: "toggle" });
    expect(keyAction("l")).toEqual({ kind: "loop" });
    expect(keyAction("2")).toEqual({ kind: "speed", index: 1 });
    expect(keyAction("ArrowRight")).toEqual({ kind: "seek", deltaMs: 1000 });
    expect(keyAction("x")).toBeNull();
  });

  it("scene shows round time and the VALORANT replay time", () => {
    const ct = clipTrack("c", 0, 2000);
    const s = buildScene(ct, new TrackIndex(ct.track, ct.rays), 500, fitTransform(ct.track.samples), { coneHalfAngleDeg: 51.5 });
    // first sight 500 ms into the round = replay 90.5 s → round starts at replay 90.0 s.
    expect(s.stamp).toBe("R4 0:00 · replay 1:30.5");
    expect(s.dots.find((d) => d.target)?.guid).toBe("en");
    expect(fmtTime(83_000)).toBe("1:23");
  });

  it("timeline click maps to round time", () => {
    const ct = clipTrack("c", 0, 2000);
    const s = buildScene(ct, new TrackIndex(ct.track), 0, fitTransform(ct.track.samples), { coneHalfAngleDeg: 51.5 });
    const l = layout(1000, 600);
    expect(timelineTime(l, s, l.timeline.x + l.timeline.w / 2)).toBe(5000);
    expect(timelineTime(l, s, -50)).toBe(0);
  });
});
