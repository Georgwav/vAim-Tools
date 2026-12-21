// Generated arena drills, one per weakness (ARCHITECTURE §9).
//
// Layout convention (same as openVaim's starter drill): the player stands at (0, 0, 10) with yaw 0
// and looks toward −z; +x is to the player's right; the floor is y = 0. Every field used below
// appears in openVaim's own scenarios at 26b770e, with the values its Studio compiles to.
//
// All templates are pure: the same params and `now` give the same bytes.
import { z } from "zod";
import type { AiDrill, DrillTemplate } from "@vaim-coach/contracts";
import { ARENA_ENV, buildScenario, type Actor, type Behavior, type Block, type Dispatcher, type Spawner, type Vec3 } from "./scenario.js";

// ---------------------------------------------------------------- params (MCP create_drill(template, params))
export const TemplateParams = z
  .object({
    /** 0 = mild, 1 = severe. Derived from the weakness z-score by `severityFromZ`. */
    severity: z.number().min(0).max(1).default(0.5),
    /** Mean signed yaw error, deg. > 0 = crosshair sat LEFT of the target (§6). */
    yawBiasDeg: z.number().min(-90).max(90).default(0),
    /** Mean signed pitch error, deg. > 0 = crosshair sat LOW (§6). */
    pitchBiasDeg: z.number().min(-90).max(90).default(0),
    /** Round length override, seconds. */
    durationS: z.number().int().min(30).max(300).optional(),
    /** pre_aim_map: VALORANT map name to pick a pre-aim drill for. Ignored by the generators. */
    map: z.string().max(40).optional(),
  })
  .strict();
export type TemplateParams = z.input<typeof TemplateParams>;
type P = z.output<typeof TemplateParams>;

/** z 1 → 0, z 4 → 1, clamped. */
export const severityFromZ = (zScore: number): number => round2(Math.min(1, Math.max(0, (zScore - 1) / 3)));

// ---------------------------------------------------------------- small helpers
const round2 = (n: number) => Math.round(n * 100) / 100;
const lerp = (a: number, b: number, t: number) => round2(a + (b - a) * t);
const v = (x: number, y: number, zz: number): Vec3 => ({ x: round2(x), y: round2(y), z: round2(zz) });
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const PLAYER = { position: v(0, 0, 10), yaw: 0 };
const RED = "#ff4655";

function floor(): Block {
  return { id: "ground", shape: "plane", position: v(0, 0, 0), rotationY: 0, size: v(100, 0.4, 100), color: "#cfd2d4", collidable: true };
}
function box(id: string, at: Vec3, size: Vec3, color = "#26303b"): Block {
  return { id, shape: "box", position: at, rotationY: 0, size, color, collidable: true };
}

// openVaim Studio enemy ranks (studio/drill.js RANKS): reaction window, aim error, heads.
const RANKS = [
  { id: "silver", reaction: [0.6, 0.75], error: 5.5, heads: false },
  { id: "gold", reaction: [0.5, 0.62], error: 4.5, heads: false },
  { id: "platinum", reaction: [0.42, 0.52], error: 3.5, heads: true },
  { id: "diamond", reaction: [0.34, 0.44], error: 2.8, heads: true },
] as const;
function shooter(severity: number): Behavior {
  // Worse weakness → a little more pressure, capped at Diamond so it stays trainable.
  const r = RANKS[Math.min(RANKS.length - 1, Math.round(severity * (RANKS.length - 1)))] ?? RANKS[0];
  return {
    kind: "shooter",
    difficulty: r.heads ? "hard" : "easy",
    reaction: [...r.reaction],
    cadence: "weapon",
    aimErrorDeg: r.error,
    maxRangeM: 80,
    engage: "stop",
    resumeDelay: [0.4, 0.8],
  };
}
const reSpawn = (lo: number, hi: number): Behavior => ({ kind: "respawn", delay: [lo, hi], mode: "reSpawner" });

function sphereTarget(id: string, name: string, radius: number): Actor {
  return {
    id,
    name,
    body: { shape: "sphere", headSize: radius, radius },
    color: RED,
    behaviors: [reSpawn(0.05, 0.15)],
    hitSlow: true,
  };
}
function bot(id: string, name: string, behaviors: Behavior[], look?: string): Actor {
  return {
    id,
    name,
    body: { shape: "humanoid", headSize: 1, bodyWidth: 0.44, bodyHeight: 0, weapon: "vandal", ...(look ? { look } : {}) },
    color: RED,
    behaviors,
    health: 150,
  };
}

/** Bias text for descriptions: "you sat 3.1° left and 1.2° low". */
function biasText(p: P): string {
  const parts: string[] = [];
  if (Math.abs(p.yawBiasDeg) >= 1) parts.push(`${Math.abs(p.yawBiasDeg).toFixed(1)}° ${p.yawBiasDeg > 0 ? "left" : "right"}`);
  if (Math.abs(p.pitchBiasDeg) >= 1) parts.push(`${Math.abs(p.pitchBiasDeg).toFixed(1)}° ${p.pitchBiasDeg > 0 ? "low" : "high"}`);
  return parts.length ? ` In your games you sat ${parts.join(" and ")} on average.` : "";
}

// ---------------------------------------------------------------- templates
type Template = (p: P, now: Date) => AiDrill;

/** Warm-up: wide flicks to medium targets, one at a time. */
const calibrationFlicks: Template = (p, now) =>
  buildScenario({
    title: "Calibration flicks",
    description: "Warm-up: one medium target at a time anywhere in a wide panel 10 m away. Flick, click, reset. Get your mouse feel before ranked.",
    type: "basic",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      blocks: [floor(), box("backdrop", v(0, 2.5, -1.5), v(12, 5, 0.4))],
      playerSpawn: PLAYER,
      spawners: [
        {
          id: "spawner-1", name: "Panel", kind: "area", actorTemplateId: "actor-1",
          position: v(0, 1.6, 0), size: v(8, 2.6, 0), rotationY: 0, faceTarget: true,
          maxAlive: 1, spawnDelay: [0.05, 0.2], minAngularGap: 2, minAngularGapFromPrevious: 12,
        },
      ],
      actors: [sphereTarget("actor-1", "Target", 0.2)],
      rules: { duration: p.durationS ?? 45, scoring: "clicking", weapon: "vandal", playerMovable: false, fireMode: "hold" },
    }),
  });

/** Overshoot / flick error: small targets packed close, so every flick is short and must stop dead. */
const microFlick: Template = (p, now) => {
  const w = lerp(3, 2, p.severity), h = lerp(1.5, 1, p.severity), r = lerp(0.12, 0.09, p.severity);
  return buildScenario({
    title: "Micro-flick",
    description: `Overshoot fix: small targets ${w} m apart at most, three at a time. Short flicks that stop on the target. Don't swing past and come back.`,
    type: "basic",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      blocks: [floor(), box("backdrop", v(0, 2.5, -1.5), v(8, 5, 0.4))],
      playerSpawn: PLAYER,
      spawners: [
        {
          id: "spawner-1", name: "Cluster", kind: "area", actorTemplateId: "actor-1",
          position: v(0, 1.6, 0), size: v(w, h, 0), rotationY: 0, faceTarget: true,
          maxAlive: 3, spawnDelay: [0.05, 0.2], minAngularGap: 2, minAngularGapFromPrevious: 3,
        },
      ],
      actors: [sphereTarget("actor-1", "Small target", r)],
      rules: { duration: p.durationS ?? 60, scoring: "clicking", weapon: "vandal", playerMovable: false, fireMode: "hold" },
    }),
  });
};

/** Crosshair placement / first-bullet: bots pop in a lane; keep the crosshair at head height. */
const headLevel: Template = (p, now) => {
  // Sat left (yaw > 0) → targets lean right, so the drill drills the side you miss. Up to 2 m.
  const shift = round2(clamp(p.yawBiasDeg / 5, -1, 1) * 2);
  const width = lerp(8, 12, p.severity);
  return buildScenario({
    title: "Head-level placement",
    description: `Crosshair placement: a bot appears anywhere in a ${width} m lane. Keep your crosshair at head height before it shows; the first bullet should already be on the head.${biasText(p)}`,
    type: "basic",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      blocks: [floor(), box("backdrop", v(0, 2.5, -14), v(width + 6, 5, 0.4))],
      playerSpawn: PLAYER,
      spawners: [
        {
          id: "spawner-1", name: "Lane", kind: "area", actorTemplateId: "actor-1",
          position: v(shift, 0.3, -6), size: v(width, 0, 8), rotationY: 0, faceTarget: true, groundSnap: true,
          maxAlive: 1, spawnDelay: [0.3, 0.9],
        },
      ],
      actors: [bot("actor-1", "Bot", [reSpawn(0.3, 0.9)])],
      rules: { duration: p.durationS ?? 60, scoring: "clicking", weapon: "vandal", playerMovable: false, fireMode: "hold" },
    }),
  });
};

/** Moving shots: strafing bots that shoot back, with cover. Stop, shoot, move. */
const counterStrafe: Template = (p, now) =>
  buildScenario({
    title: "Counter-strafe duels",
    description: "Moving shots fix: strafing bots that shoot back. Peek from the boxes, counter-strafe to a full stop, then shoot. Shots while moving miss and get you killed.",
    type: "basic",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      blocks: [floor(), box("cover-l", v(-3, 0.6, 6), v(1.5, 1.2, 1.5)), box("cover-r", v(3, 0.6, 6), v(1.5, 1.2, 1.5)), box("backdrop", v(0, 2.5, -14), v(20, 5, 0.4))],
      playerSpawn: PLAYER,
      spawners: [
        {
          id: "spawner-1", name: "Strafers", kind: "area", actorTemplateId: "actor-1",
          position: v(0, 0.3, -5), size: v(12, 0, 6), rotationY: 0, faceTarget: true, groundSnap: true,
          maxAlive: 2, spawnDelay: [0.4, 0.9],
        },
      ],
      actors: [
        bot("actor-1", "Strafer", [
          { kind: "strafe", speed: [2.97, 5.4], dwell: [0.15, 0.5], travel: [1, 2], counterStrafe: true },
          shooter(p.severity),
          reSpawn(0.4, 0.9),
        ]),
      ],
      rules: { duration: p.durationS ?? 60, scoring: "clicking", weapon: "vandal", playerMovable: true, fireMode: "hold", playerDeath: "endRound" },
    }),
  });

/**
 * Hold layout: two pillars 14 m out; a bot behind each swings into the open, pauses, and goes
 * back. Long random quiet between swings trains reacting after waiting, like a real hold.
 */
function holdLayout(quiet: [number, number], swing: (side: -1 | 1) => Behavior[], looks: [string, string]) {
  const blocks = [floor(), box("pillar-l", v(-3, 1.5, -4), v(2, 3, 2)), box("pillar-r", v(3, 1.5, -4), v(2, 3, 2)), box("backdrop", v(0, 2.5, -14), v(20, 5, 0.4))];
  const actors = [bot("actor-1", "Left swing", swing(-1), looks[0]), bot("actor-2", "Right swing", swing(1), looks[1])];
  const dispatchers: Dispatcher[] = [
    {
      id: "dispatcher-1", name: "Swings",
      routes: [{ templateId: "actor-1", streak: [1, 1] }, { templateId: "actor-2", streak: [1, 1] }],
      order: "random", maxAlive: 1, interval: quiet, faceTarget: true,
    },
  ];
  return { blocks, actors, dispatchers, spawners: [] as Spawner[] };
}
// Hidden behind a pillar as seen from (0, 0, 10) → out in the open → back. Pillar spans x ±(2..4), z −5..−3.
const swingPath = (side: -1 | 1) => [v(side * 3.2, 0, -6.5), v(side * 0.8, 0, -6.5), v(side * 3.2, 0, -6.5)];

/** Slow first shot: long quiet holds broken by random swings from cover. */
const swingHolds: Template = (p, now) => {
  const quiet: [number, number] = [lerp(3, 4, p.severity), lerp(7, 10, p.severity)];
  const exposed = lerp(0.6, 0.35, p.severity);
  const L = holdLayout(
    quiet,
    (side) => [
      { kind: "cross", waypoints: swingPath(side), speed: 5.4, respawn: true, interval: quiet, killImmediate: false, counterStrafe: true, pauses: [{ at: 1, wait: exposed }] },
      shooter(p.severity),
    ],
    ["jett", "reyna"],
  );
  return buildScenario({
    title: "Quiet holds, random swings",
    description: `Slow first shot fix: hold the gap between two pillars. A bot swings out after ${quiet[0]}-${quiet[1]} s of nothing, stays ${exposed} s and shoots back. Stay sharp through the quiet.`,
    type: "basic",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      ...L,
      playerSpawn: PLAYER,
      rules: { duration: p.durationS ?? 90, scoring: "clicking", weapon: "vandal", playerMovable: false, fireMode: "hold", playerDeath: "endRound" },
    }),
  });
};

/** Anti-flash: a Phoenix curveball from behind the pillar, then the swing. Turn away, turn back, shoot. */
const antiFlash: Template = (p, now) => {
  const quiet: [number, number] = [2, 4];
  const L = holdLayout(
    quiet,
    (side) => [
      {
        kind: "cross", waypoints: swingPath(side), speed: 5.4, respawn: true, interval: quiet, killImmediate: false, counterStrafe: true,
        flashStops: [{ at: 1, target: v(side * 1.5, 2.2, -4.5), wait: 1, curve: side < 0 ? "right" : "left" }],
        pauses: [{ at: 1, wait: 1 }],
      },
      shooter(p.severity),
    ],
    ["phoenix", "phoenix"],
  );
  return buildScenario({
    title: "Anti-flash swings",
    description: "Anti-flash: a curveball pops from behind a pillar, then the bot swings. Turn away from the flash, turn back and take the fight.",
    type: "flash",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      ...L,
      playerSpawn: PLAYER,
      rules: { duration: p.durationS ?? 60, scoring: "clicking", weapon: "vandal", playerMovable: false, fireMode: "hold", playerDeath: "endRound" },
    }),
  });
};

/**
 * Tracking: a bot strafes side to side in a lane and stops now and then, like openVaim's own BOT TRACKING.
 * Hold the mouse and keep the crosshair on it; the score is time on target (head counts double).
 * Worse tracking → a faster bot with shorter runs (more direction changes) in a wider lane.
 */
const tracking: Template = (p, now) => {
  const speed = lerp(4, 5.4, p.severity), lane = lerp(5, 7, p.severity);
  const move: [number, number] = [lerp(1.4, 0.9, p.severity), lerp(2.4, 1.8, p.severity)];
  return buildScenario({
    title: "Strafe tracking",
    description: `Tracking fix: a bot strafes in a ${lane} m lane 8 m away at ${speed} m/s and stops now and then. Hold the mouse and keep your crosshair on its head the whole round. Follow it smoothly; don't jump ahead of it.`,
    type: "basic",
    now,
    doc: () => ({
      environment: { ...ARENA_ENV },
      blocks: [floor(), box("backdrop", v(0, 2.5, -14), v(lane + 10, 5, 0.4))],
      playerSpawn: PLAYER,
      spawners: [
        {
          id: "spawner-1", name: "Strafer", kind: "area", actorTemplateId: "actor-1",
          position: v(0, 0.3, 2), size: v(0, 0, 0), rotationY: 0, faceTarget: true, groundSnap: true,
          maxAlive: 1, spawnDelay: [0.05, 0.05],
        },
      ],
      actors: [
        bot("actor-1", "Strafer", [
          { kind: "strafe", speed: [speed, speed], counterStrafe: true, dwell: [0, 0], travel: [lane, lane], stopGo: { move, stop: [0.35, 0.8] } },
          reSpawn(1.5, 1.8),
        ], "bot"),
      ],
      rules: {
        duration: p.durationS ?? 60, scoring: "tracking", weapon: "vandal", playerMovable: false, fireMode: "hold",
        targetsInvincible: true, trackingZones: true, trackNoFire: true, trackMs: true,
      },
    }),
  });
};

/**
 * One generator per contract template. `pre_aim_map` generates the arena head-level drill; the
 * planner prefers a real pre-aim drill on the same map from the lobby when one exists (plan.ts).
 */
export const TEMPLATES: Record<DrillTemplate, Template> = {
  calibration_flicks: calibrationFlicks,
  micro_flick: microFlick,
  pre_aim_map: headLevel,
  counter_strafe: counterStrafe,
  hold_swing: swingHolds,
  anti_flash: antiFlash,
  tracking,
};

/** Build a generated drill. Params are parsed (MCP input is untrusted). */
export function generateDrill(template: DrillTemplate, params: TemplateParams = {}, now: Date = new Date()): AiDrill {
  return TEMPLATES[template](TemplateParams.parse(params), now);
}
