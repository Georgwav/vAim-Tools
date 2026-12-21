// Trainer aim profile (get_aim_profile). Deterministic: same rounds → same profile and lines (CLAUDE.md rule 4).
// Each metric is one value per round (target-level data → the round's median), then the median of the newer half
// of those rounds vs the older half. Weaknesses = the metrics furthest on the wrong side of a reference value.
import { AimProfile, type AimMetric, type AimMetricName, type AimRound, type AimTarget, type DrillTemplate } from "@vaim-coach/contracts";

/** Below this many rounds with a metric, it is shown but never named a weakness. */
export const MIN_ROUNDS = 3;
/** Recent vs previous needs this many rounds with the metric (two per half). */
export const MIN_SPLIT = 4;

type Unit = "ms" | "share" | "deg";
interface Spec {
  unit: Unit;
  better: "lower" | "higher";
  /**
   * Reference for a solid trainer player (not pro level). Picked from openVaim's own result screens and common
   * aim-trainer benchmarks; a constant here because config has no trainer section. Only used to rank weaknesses.
   */
  ref: number;
  template: DrillTemplate;
  /** Plain sentence; `{v}` is the formatted value. */
  text: string;
}

const SPECS: Record<AimMetricName, Spec> = {
  reaction_ms: { unit: "ms", better: "lower", ref: 250, template: "hold_swing", text: "You react in {v}" },
  kill_ms: { unit: "ms", better: "lower", ref: 600, template: "calibration_flicks", text: "A kill takes you {v}" },
  first_shot_hit_rate: { unit: "share", better: "higher", ref: 0.6, template: "micro_flick", text: "Your first shot hits {v} of the time" },
  accuracy: { unit: "share", better: "higher", ref: 0.65, template: "micro_flick", text: "You hit {v} of your shots" },
  headshot_share: { unit: "share", better: "higher", ref: 0.4, template: "pre_aim_map", text: "{v} of your kills are headshots" },
  overshoot_share: { unit: "share", better: "lower", ref: 0.35, template: "micro_flick", text: "{v} of your flicks stop past the target" },
  undershoot_share: { unit: "share", better: "lower", ref: 0.35, template: "micro_flick", text: "{v} of your flicks stop short of the target" },
  flick_straightness: { unit: "share", better: "higher", ref: 0.85, template: "micro_flick", text: "Your flicks are {v} straight" },
  miss_err_deg: { unit: "deg", better: "lower", ref: 1, template: "micro_flick", text: "Your misses land {v} off the target" },
  tracking_on_target: { unit: "share", better: "higher", ref: 0.6, template: "tracking", text: "You stay on a moving target {v} of the time" },
  moving_shot_share: { unit: "share", better: "lower", ref: 0.15, template: "counter_strafe", text: "{v} of your shots are fired while moving" },
};
export const AIM_TEMPLATE: Readonly<Record<AimMetricName, DrillTemplate>> = Object.fromEntries(
  Object.entries(SPECS).map(([k, s]) => [k, s.template]),
) as Record<AimMetricName, DrillTemplate>;

/** Changes inside this band are "same": 5 % of the value (at least 10 ms / 0.1°) for times and angles, 3 points for shares. */
function same(unit: Unit, a: number, b: number): boolean {
  const d = Math.abs(a - b);
  if (unit === "share") return d < 0.03;
  return d < Math.max(unit === "ms" ? 10 : 0.1, 0.05 * Math.abs(b));
}

const median = (xs: readonly number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] ?? null) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
};
const ofTargets = (r: AimRound, pick: (t: AimTarget) => number | null) =>
  median(r.targets.map(pick).filter((x): x is number => x !== null));
const shareOfStops = (r: AimRound, stop: "over" | "under"): number | null => {
  const s = r.targets.filter((t) => t.stop !== null);
  return s.length ? s.filter((t) => t.stop === stop).length / s.length : null;
};

/** One value per round for each metric (null = the round didn't measure it). */
function valueOf(m: AimMetricName, r: AimRound): number | null {
  switch (m) {
    case "reaction_ms": return ofTargets(r, (t) => t.reactionMs);
    case "kill_ms": return ofTargets(r, (t) => t.killMs) ?? r.avgKillMs;
    case "first_shot_hit_rate": return r.firstShotHitRate;
    case "accuracy": return r.accuracy;
    case "headshot_share": return r.headshots !== null && r.kills ? Math.min(1, r.headshots / r.kills) : null;
    case "overshoot_share": return r.overshootRatio ?? shareOfStops(r, "over");
    case "undershoot_share": return r.undershootRatio ?? shareOfStops(r, "under");
    case "flick_straightness": return ofTargets(r, (t) => t.straightness);
    case "miss_err_deg": return ofTargets(r, (t) => t.missErrDeg);
    case "tracking_on_target": return r.trackingOnTarget ?? ofTargets(r, (t) => t.onTarget);
    case "moving_shot_share": return r.movingShotRatio;
  }
}

export function formatValue(unit: Unit, v: number): string {
  if (unit === "ms") return `${Math.round(v)} ms`;
  if (unit === "deg") return `${v.toFixed(1)}°`;
  return `${Math.round(v * 100)}%`;
}

const round4 = (x: number) => Math.round(x * 10_000) / 10_000;

/** Line for a metric: "You react in 245 ms (was 262 ms)". */
export function metricLine(m: AimMetricName, value: number, previous: number | null): string {
  const s = SPECS[m];
  const base = s.text.replace("{v}", formatValue(s.unit, value));
  const line = previous === null ? base : `${base} (was ${formatValue(s.unit, previous)})`;
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function metric(m: AimMetricName, rounds: readonly AimRound[]): AimMetric | null {
  const vals = rounds.map((r) => valueOf(m, r)).filter((x): x is number => x !== null && Number.isFinite(x));
  if (!vals.length) return null;
  const s = SPECS[m];
  const split = vals.length >= MIN_SPLIT ? Math.floor(vals.length / 2) : 0;
  const value = median(vals.slice(split)) ?? 0;
  const previous = split ? median(vals.slice(0, split)) : null;
  let trend: AimMetric["trend"] = null;
  if (previous !== null) {
    trend = same(s.unit, value, previous) ? "same" : (value < previous) === (s.better === "lower") ? "better" : "worse";
  }
  return { metric: m, value: round4(value), previous: previous === null ? null : round4(previous), n: vals.length, trend, line: metricLine(m, value, previous) };
}

/** How far a metric sits on the wrong side of its reference (0 = at or better than it), plus a little for getting worse. */
export function badness(m: AimMetric): number {
  if (m.value === null) return 0;
  const s = SPECS[m.metric];
  const off = s.better === "lower" ? (m.value - s.ref) / s.ref : (s.ref - m.value) / s.ref;
  return Math.max(0, off) + (m.trend === "worse" ? 0.1 : 0);
}

function goal(m: AimMetricName): string {
  const s = SPECS[m];
  return `${s.better === "lower" ? "under" : "over"} ${formatValue(s.unit, s.ref)}`;
}

/** The profile of the newest `limit` rounds (rounds in any order). */
export function buildAimProfile(all: readonly AimRound[], limit = 50): AimProfile {
  const rounds = [...all].sort((a, b) => a.at - b.at || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)).slice(-limit);
  const metrics = (Object.keys(SPECS) as AimMetricName[]).map((m) => metric(m, rounds)).filter((x): x is AimMetric => x !== null);

  const byCode = new Map<string, { code: string; name: string | null; rounds: number; last: number }>();
  for (const r of rounds) {
    const d = byCode.get(r.code) ?? { code: r.code, name: r.name, rounds: 0, last: 0 };
    d.rounds++; d.last = r.at; d.name = r.name ?? d.name;
    byCode.set(r.code, d);
  }
  const drills = [...byCode.values()]
    .sort((a, b) => b.rounds - a.rounds || b.last - a.last || (a.code < b.code ? -1 : 1))
    .slice(0, 10)
    .map(({ code, name, rounds: n }) => ({ code, name, rounds: n }));

  const weaknesses = metrics
    .filter((m) => m.n >= MIN_ROUNDS)
    .map((m) => ({ m, bad: badness(m) }))
    .filter((x) => x.bad > 0)
    .sort((a, b) => b.bad - a.bad || a.m.metric.localeCompare(b.m.metric))
    .slice(0, 3)
    .map(({ m }) => ({ metric: m.metric, line: `${m.line}; aim for ${goal(m.metric)}`.slice(0, 200), template: SPECS[m.metric].template }));

  return AimProfile.parse({
    rounds: rounds.length,
    detailed: rounds.filter((r) => r.source === "native").length,
    firstAt: rounds[0]?.at ?? null,
    lastAt: rounds.at(-1)?.at ?? null,
    drills,
    metrics,
    weaknesses,
  });
}
