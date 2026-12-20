import type { Calibration } from "./calibration.js";
import { isHead } from "./calibration.js";
import type { Engagement, FirstBullet, MetricValues, Outcome } from "@vaim-coach/contracts";
import { INTERNAL, type Settings } from "./settings.js";
import { aimError, angleBetween, dist, signedPitch, type AimError } from "./geometry.js";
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

type Ev = { t: number; shot?: ShotEvent; dmg?: DamageEvent };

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

    for (const enemy of [...id.enemies].sort()) {
      const shots = myShots.filter((s) => shotTarget.get(s) === enemy);
      const between = damage.filter(
        (d) =>
          (d.damager_subject === id.me && d.victim_subject === enemy) ||
          (d.damager_subject === enemy && d.victim_subject === id.me),
      );
      for (const chain of eventChains(shots, between, cfg.engagement.quietEndMs)) {
        const e = buildEngagement(ctx, round, chain, enemy, deaths);
        if (e) out.push(e);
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

/**
 * Split the shots and damage between me and one enemy into chains: a new
 * chain starts after `quietMs` without events, and a kill ends a chain.
 * Every chain is one engagement, so every kill I make or take has one.
 */
function eventChains(shots: ShotEvent[], between: DamageEvent[], quietMs: number): Ev[][] {
  const events: Ev[] = [
    ...shots.map((shot): Ev => ({ t: shot.time_ms, shot })),
    ...between.map((dmg): Ev => ({ t: dmg.time_ms, dmg })),
  ].sort((a, b) => a.t - b.t);
  const chains: Ev[][] = [];
  let cur: Ev[] = [];
  for (const ev of events) {
    const prev = cur[cur.length - 1];
    if (prev && ev.t - prev.t > quietMs) {
      chains.push(cur);
      cur = [];
    }
    cur.push(ev);
    if (ev.dmg?.killed) {
      chains.push(cur);
      cur = [];
    }
  }
  if (cur.length) chains.push(cur);
  return chains;
}

/**
 * First sight without line of sight (ARCHITECTURE §6, v1).
 *
 * Cone entry is useless here: enemies enter the wide view cone through walls,
 * so the error there is just the cone edge. Instead walk back from the first
 * event while I was reacting to this enemy: either my view was turning
 * (a flick, overshoot included) or the enemy was already near my crosshair
 * (a held angle). The earliest such sample is the reaction onset; the error
 * there is where my crosshair sat when the fight started. Capped at
 * confirmWindowMs before the first event.
 */
function reactionOnset(ctx: Ctx, enemy: string, firstEvent: number): number {
  const me = ctx.tracks.get(ctx.id.me);
  if (!me) return firstEvent;
  const floor = firstEvent - ctx.cfg.engagement.confirmWindowMs;
  const times = me.timesBetween(floor, firstEvent);
  if (times[times.length - 1] !== firstEvent) times.push(firstEvent);
  let onset = firstEvent;
  for (let i = times.length - 1; i > 0; i--) {
    const t1 = times[i] ?? firstEvent;
    const t0 = times[i - 1] ?? firstEvent;
    const p0 = me.at(t0, INTERNAL.maxPoseGapMs);
    const p1 = me.at(t1, INTERNAL.maxPoseGapMs);
    const e0 = errAt(ctx, t0, enemy);
    if (!p0 || !p1 || !e0) break;
    const speed = (angleBetween(p0.yaw, signedPitch(p0.pitch), p1.yaw, signedPitch(p1.pitch)) / Math.max(1, t1 - t0)) * 1000;
    const turning = speed >= INTERNAL.flickSpeedDegS;
    const near = e0.err.total <= INTERNAL.nearCrosshairDeg;
    if (!turning && !near) break;
    onset = t0;
  }
  return onset;
}

function buildEngagement(
  ctx: Ctx,
  round: RoundInfo,
  inEng: Ev[],
  enemy: string,
  deaths: Map<string, DamageEvent>,
): Detected | null {
  const { cfg, id } = ctx;
  const me = id.me;
  const first = inEng[0];
  const lastEv = inEng[inEng.length - 1];
  if (!first || !lastEv) return null;
  const killed = lastEv.dmg?.killed === true;
  const end = killed ? lastEv.t : lastEv.t + cfg.engagement.quietEndMs;

  const engShots = inEng.flatMap((e) => (e.shot ? [e.shot] : []));
  const myDmg = inEng.flatMap((e) => (e.dmg?.damager_subject === me ? [e.dmg] : []));
  const killEv = inEng.find((e) => e.dmg?.killed)?.dmg;

  const myActs = inEng.some((e) => e.shot || e.dmg?.damager_subject === me);
  const start = reactionOnset(ctx, enemy, first.t);
  const sight = errAt(ctx, start, enemy);
  // Shot in the back without ever facing them: not an aim duel.
  if (!myActs && !(sight && inCone(ctx, sight))) return null;
  const firstShot = engShots[0] ?? null;
  const firstDmg = myDmg[0] ?? null;

  // Overshoot: did yaw_err cross zero by more than the threshold before the first shot?
  let overshootDeg: number | null = null;
  if (firstShot && sight) {
    const s0 = Math.sign(sight.err.yaw);
    let worst = 0;
    const times = (ctx.tracks.get(me)?.timesBetween(start, firstShot.time_ms) ?? []);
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
    t_first_shot: firstShot ? firstShot.time_ms - start : null,
    t_first_dmg: firstDmg ? firstDmg.time_ms - start : null,
    moving_shot_share: moving === null ? null : round2(moving),
  };
  const enemyInfo = ctx.match.players.find((p) => p.subject === enemy);
  const rel = (t: number) => Math.max(0, t - round.start_ms);
  const engagement: Engagement = {
    id: `${ctx.match.match_id}:r${round.round}:${Math.round(start)}:${enemy.slice(0, 8)}`,
    matchId: ctx.match.match_id,
    round: round.round,
    enemyGuid: String(enemyInfo?.character_net_guids.at(-1) ?? enemy),
    enemyAgent: enemyInfo?.agent ?? null,
    weapon: firstShot?.weapon_name ?? firstDmg?.weapon_name ?? null,
    firstSightMs: rel(start),
    firstShotMs: firstShot ? rel(firstShot.time_ms) : null,
    firstDmgMs: firstDmg ? rel(firstDmg.time_ms) : null,
    endMs: rel(Math.max(end, start)),
    replayMs: start,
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
