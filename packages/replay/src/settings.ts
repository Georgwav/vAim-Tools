import { CoachConfig, DEFAULT_CONFIG, parseConfig } from "@vaim-coach/contracts";

/**
 * Internal analysis constants. These are measurement details, not user
 * knobs, so they live here rather than in CoachConfig.
 */
export const INTERNAL = {
  /** Gaps up to this long still count as one continuous in-cone window. */
  coneGapToleranceMs: 100,
  /** Max ms between a magazine decrease and the damage that bullet caused. */
  shotHitWindowMs: 150,
  /** Damage may be replicated slightly before the ammo write. */
  shotHitLeadMs: 50,
  /** Pose interpolation refuses gaps longer than this (pawn not replicated / dead). */
  maxPoseGapMs: 250,
  /** Minimum samples before calibration trusts the data over the defaults. */
  minCalibrationSamples: 5,
  /** Fallback offsets above the pawn origin (cm) when a match has too few samples. */
  defaultEyeZ: 64,
  defaultHeadZ: 60,
  /** A crouched head sits at least this much lower than a standing one (cm). */
  crouchSplitCm: 20,
  /** Screen aspect used to derive the vertical half-FOV from the horizontal one. */
  aspect: 16 / 9,
} as const;

export type Settings = CoachConfig;

export function toSettings(config: CoachConfig | undefined): Settings {
  return config ? CoachConfig.parse(config) : DEFAULT_CONFIG;
}

export { parseConfig };
