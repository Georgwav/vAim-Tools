import type { Calibration } from "./calibration.js";
import { isHead } from "./calibration.js";
import type { Engagement, FirstBullet, MetricValues, Outcome } from "@vaim-coach/contracts";
import { INTERNAL, type Settings } from "./settings.js";
import { aimError, dist, type AimError } from "./geometry.js";
import type { IdentityResult } from "./identity.js";
import type { DamageEvent, MatchData, RoundInfo, ShotEvent, Vec3 } from "./ingest/types.js";
import type { Pose, Track } from "./tracks.js";

/** A detected engagement: the contract row plus what the report needs that the contract does not carry. */
export interface Detected {
  engagement: Engagement;
  enemySubject: string;
  shots: number;
}

type Identity = Extract<IdentityResult, { ok: true }>;

interface Ctx {
  match: MatchData;
  tracks: Map<string, Track>;
  id: Identity;
  cal: Calibration;
  cfg: Settings;
  hHalf: number;
  vHalf: number;
}

interface Window {
  start: number;
  end: number;
}

/**
 * Detect my engagements (ARCHITECTURE §6, v1: view cone, no line of sight)
 * and compute their metrics (§7). Pure and deterministic.
 */
export function detectEngagements(
  match: MatchData,
  tracks: Map<string, Track>,
  id: Identity,
  cal: Calibration,
  cfg: Settings,
): Detected[] {
  const hHalf = cfg.engagement.viewConeHalfAngleDeg;
  // Vertical half-FOV of a 16:9 view with that horizontal half-FOV.
  const vHalf = (Math.atan(Math.tan((hHalf * Math.PI) / 180) / INTERNAL.aspect) * 180) / Math.PI;
  const ctx: Ctx = { match, tracks, id, cal, cfg, hHalf, vHalf };
  const me = tracks.get(id.me);
  if (!me) return [];

  const rounds = [...match.rounds].sort((a, b) => a.start_ms - b.start_ms);
  const out: Detected[] = [];
  rounds.forEach((round, i) => {
    const roundEnd = round.end_ms ?? rounds[i + 1]?.start_ms ?? Number.POSITIVE_INFINITY;
    const inRound = (t: number) => t >= round.start_ms && t < roundEnd;
    const damage = match.damage.filter((d) => inRound(d.time_ms)).sort((a, b) => a.time_ms - b.time_ms);
    const myShots = match.shots
      .filter((s) => s.subject === id.me && inRound(s.time_ms))
      .sort((a, b) => a.time_ms - b.time_ms);
    const deaths = new Map<string, DamageEvent>();
    for (const d of damage) if (d.killed && d.victim_subject && !deaths.has(d.victim_subject)) deaths.set(d.victim_subject, d);

    const shotTarget = attributeShots(ctx, myShots);
    const myDeath = deaths.get(id.me)?.time_ms ?? Number.POSITIVE_INFINITY;
    const roundStop = Math.min(roundEnd, me.t[me.length - 1] ?? 0);

    for (const enemy of [...id.enemies].sort()) {
      const enemyDeath = deaths.get(enemy)?.time_ms ?? Number.POSITIVE_INFINITY;
      const scanEnd = Math.min(roundStop, myDeath, enemyDeath);
      const windows = coneWindows(ctx, me, enemy, round.start_ms, scanEnd);
      const shots = myShots.filter((s) => shotTarget.get(s) === enemy);
      const between = damage.filter(
        (d) =>
          (d.damager_subject === id.me && d.victim_subject === enemy) ||
          (d.damager_subject === enemy && d.victim_subject === id.me),
      );
      let busyUntil = -Infinity;
      for (const w of windows) {
        if (w.start < busyUntil) continue;
        const e = buildEngagement(ctx, round, w, enemy, shots, between, deaths);
        if (!e) continue;
        out.push(e);
        busyUntil = e.engagement.replayMs + (e.engagement.endMs - e.engagement.firstSightMs);
      }
    }
  });
  return out.sort((a, b) => a.engagement.replayMs - b.engagement.replayMs || a.enemySubject.localeCompare(b.enemySubject));
}

function eyeOf(p: Pose, cal: Calibration): Vec3 {
  return { x: p.pos.x, y: p.pos.y, z: p.pos.z + cal.eye_z };
}

function headOf(p: Pose, cal: Calibration): Vec3 {
  // v1: no posture signal in movement.parquet, so the standing offset is used.
  return { x: p.pos.x, y: p.pos.y, z: p.pos.z + cal.head_z_standing };
}

function errAt(ctx: Ctx, t: number, enemy: string): { err: AimError; range: number; me: Pose } | null {
  const mp = ctx.tracks.get(ctx.id.me)?.at(t, INTERNAL.maxPoseGapMs);
  const ep = ctx.tracks.get(enemy)?.at(t, INTERNAL.maxPoseGapMs);
  if (!mp || !ep) return null;
  const eye = eyeOf(mp, ctx.cal);
  const head = headOf(ep, ctx.cal);
  return { err: aimError(eye, mp.yaw, mp.pitch, head), range: dist(eye, head), me: mp };
}

function inCone(ctx: Ctx, e: { err: AimError; range: number } | null): boolean {
  return !!e && Math.abs(e.err.yaw) <= ctx.hHalf && Math.abs(e.err.pitch) <= ctx.vHalf && e.range <= ctx.cfg.engagement.maxRangeCm;
}

function coneWindows(ctx: Ctx, me: Track, enemy: string, from: number, to: number): Window[] {
  const windows: Window[] = [];
  let cur: Window | null = null;
  for (const t of me.timesBetween(from, to)) {
    if (inCone(ctx, errAt(ctx, t, enemy))) {
      if (cur && t - cur.end <= INTERNAL.coneGapToleranceMs + 1e-9) cur.end = t;
      else {
        if (cur) windows.push(cur);
        cur = { start: t, end: t };
      }
    }
  }
  if (cur) windows.push(cur);
  return windows;
}

/** Each of my shots goes to the in-cone enemy closest to the crosshair, or nobody. */
function attributeShots(ctx: Ctx, shots: ShotEvent[]): Map<ShotEvent, string> {
  const out = new Map<ShotEvent, string>();
  for (const s of shots) {
    let best: { enemy: string; angle: number } | null = null;
    for (const enemy of ctx.id.enemies) {
      const e = errAt(ctx, s.time_ms, enemy);
      if (!e || !inCone(ctx, e)) continue;
      if (!best || e.err.total < best.angle) best = { enemy, angle: e.err.total };
    }
    if (best) out.set(s, best.enemy);
  }
  return out;
}

function buildEngagement(
  ctx: Ctx,
  round: RoundInfo,
  w: Window,
  enemy: string,
  shots: ShotEvent[],
  between: DamageEvent[],
  deaths: Map<string, DamageEvent>,
): Detected | null {
  const { cfg, id } = ctx;
  const me = id.me;
  type Ev = { t: number; kind: "shot" | "dmg"; shot?: ShotEvent; dmg?: DamageEvent };
  const events: Ev[] = [
    ...shots.filter((s) => s.time_ms >= w.start).map((s): Ev => ({ t: s.time_ms, kind: "shot", shot: s })),
    ...between.filter((d) => d.time_ms >= w.start).map((d): Ev => ({ t: d.time_ms, kind: "dmg", dmg: d })),
  ].sort((a, b) => a.t - b.t);
  const first = events[0];
  if (!first || first.t > w.start + cfg.engagement.confirmWindowMs) return null;

  // Chain events until a quiet gap or a death.
  let last = first.t;
  let end = first.t + cfg.engagement.quietEndMs;
  const inEng: Ev[] = [];
  for (const ev of events) {
    if (ev.t - last > cfg.engagement.quietEndMs) break;
    inEng.push(ev);
    last = ev.t;
    end = ev.t + cfg.engagement.quietEndMs;
    if (ev.dmg?.killed) {
      end = ev.t;
      break;
    }
  }

  const engShots = inEng.flatMap((e) => (e.shot ? [e.shot] : []));
  const myDmg = inEng.flatMap((e) => (e.dmg?.damager_subject === me ? [e.dmg] : []));
  const killEv = inEng.find((e) => e.dmg?.killed)?.dmg;

  const sight = errAt(ctx, w.start, enemy);
  const firstShot = engShots[0] ?? null;
  const firstDmg = myDmg[0] ?? null;

  // Overshoot: did yaw_err cross zero by more than the threshold before the first shot?
  let overshootDeg: number | null = null;
  if (firstShot && sight) {
    const s0 = Math.sign(sight.err.yaw);
    let worst = 0;
    const times = (ctx.tracks.get(me)?.timesBetween(w.start, firstShot.time_ms) ?? []);
    times.push(firstShot.time_ms);
    for (const t of times) {
      const e = errAt(ctx, t, enemy);
      if (e && s0 !== 0) worst = Math.max(worst, -s0 * e.err.yaw);
    }
    overshootDeg = worst > cfg.thresholds.overshootDeg ? worst : 0;
  }

  let moving: number | null = null;
  if (engShots.length) {
    let total = 0;
    let mov = 0;
    for (const s of engShots) {
      const p = ctx.tracks.get(me)?.at(s.time_ms, INTERNAL.maxPoseGapMs);
      total += s.count;
      if (p && p.hspeed > cfg.thresholds.movingSpeedCmS) mov += s.count;
    }
    moving = total ? mov / total : null;
  }

  // No shot fired counts as "miss" (the contract has no null here).
  let firstBullet: FirstBullet = "miss";
  if (firstShot) {
    const next = engShots[1]?.time_ms ?? Number.POSITIVE_INFINITY;
    const hit = myDmg.find(
      (d) =>
        d.time_ms >= firstShot.time_ms - INTERNAL.shotHitLeadMs &&
        d.time_ms <= Math.min(firstShot.time_ms + INTERNAL.shotHitWindowMs, next),
    );
    if (hit) firstBullet = boneClass(hit.bone);
  }

  let outcome: Outcome = "disengaged";
  if (killEv?.victim_subject === enemy && killEv.damager_subject === me) outcome = "won";
  else if (killEv?.victim_subject === me && killEv.damager_subject === enemy) {
    outcome = "lost";
    const ed = deaths.get(enemy);
    if (ed && id.teammates.has(ed.damager_subject ?? "") && ed.time_ms >= killEv.time_ms && ed.time_ms - killEv.time_ms <= cfg.engagement.tradeWindowMs)
      outcome = "traded";
  }

  const firstShotAim = firstShot ? errAt(ctx, firstShot.time_ms, enemy) : null;
  const metrics: MetricValues = {
    xhair_yaw_err: sight ? round2(sight.err.yaw) : null,
    xhair_pitch_err: sight ? round2(sight.err.pitch) : null,
    flick_err: firstShotAim ? round2(firstShotAim.err.total) : null,
    overshoot: overshootDeg === null ? null : round2(overshootDeg),
    t_first_shot: firstShot ? firstShot.time_ms - w.start : null,
    t_first_dmg: firstDmg ? firstDmg.time_ms - w.start : null,
    moving_shot_share: moving === null ? null : round2(moving),
  };
  const enemyInfo = ctx.match.players.find((p) => p.subject === enemy);
  const rel = (t: number) => Math.max(0, t - round.start_ms);
  const engagement: Engagement = {
    id: `${ctx.match.match_id}:r${round.round}:${Math.round(w.start)}:${enemy.slice(0, 8)}`,
    matchId: ctx.match.match_id,
    round: round.round,
    enemyGuid: String(enemyInfo?.character_net_guids.at(-1) ?? enemy),
    enemyAgent: enemyInfo?.agent ?? null,
    weapon: firstShot?.weapon_name ?? firstDmg?.weapon_name ?? null,
    firstSightMs: rel(w.start),
    firstShotMs: firstShot ? rel(firstShot.time_ms) : null,
    firstDmgMs: firstDmg ? rel(firstDmg.time_ms) : null,
    endMs: rel(Math.max(end, w.start)),
    replayMs: w.start,
    metrics,
    firstBullet,
    outcome,
  };
  return { engagement, enemySubject: enemy, shots: engShots.reduce((a, s) => a + s.count, 0) };
}

export function boneClass(bone: string | null): FirstBullet {
  if (isHead(bone)) return "head";
  if (bone && /leg|foot|calf|thigh|knee/i.test(bone)) return "leg";
  return "body";
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
