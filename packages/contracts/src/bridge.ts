import { z } from "zod";
import { EpochMs, Id, ProbeResult } from "./common.js";
import { GameLook } from "./look.js";
import { MetricName } from "./metrics.js";
import { ClipSummary } from "./replay.js";
import { DrillRef, DrillTemplate, Playlist, RoundResult, AiDrill, AiPlaylist, WarmupFocus } from "./trainer.js";

/**
 * Messages between the in-page adapter and Coach over CDP (ARCHITECTURE §4).
 * page → Coach: Runtime.addBinding("__coach"), payload = JSON string of PageToCoach.
 * Coach → page: Runtime.evaluate calling window[BRIDGE_RECEIVE](msg) with a CoachToPage.
 * No tokens ever go through the page.
 */
export const BRIDGE_BINDING = "__coach";
/** Global the adapter defines; Coach delivers each CoachToPage by calling `window.__coachReceive(msg)`. */
export const BRIDGE_RECEIVE = "__coachReceive";
export const BRIDGE_PROTOCOL = 1;

/** Features the adapter can provide; each is backed by one hook with a probe(). */
export const Feature = z.enum([
  "lobbyButton",
  "badge",
  "panel",
  "roundHistory",
  "playlistsRead",
  "playlistsWrite",
  "drillsRead",
  "drillsWrite",
  "playlistStart",
  "updaterTrigger",
  "pointerLockSleep",
  "gameLook",
  /** Coach's look for openVaim's own screens (CSS only; off during rounds). */
  "skin",
]);
export type Feature = z.infer<typeof Feature>;

export const FeatureMatrix = z.partialRecord(Feature, ProbeResult);
export type FeatureMatrix = z.infer<typeof FeatureMatrix>;

/**
 * Trainer vs match for one metric a drill type trains (TEMPLATE_FOR_METRIC): the per-match median of |metric|
 * next to the rounds of that drill type played before each match. Deterministic; Coach writes the line.
 */
export const CarryOver = z.object({
  metric: MetricName,
  template: DrillTemplate,
  /** One plain sentence, e.g. "Crosshair placement: better in your last 3 matches, after 40 pre-aim rounds". */
  line: z.string().max(200),
  /** Recent matches vs the ones before (every §7 metric is lower-is-better). */
  trend: z.enum(["better", "worse", "same"]),
  /** How many of the newest matches count as recent. */
  recent: z.number().int().positive(),
  /** Oldest first. rounds = rounds of `template` played after the match before and up to this one. */
  matches: z.array(z.object({ at: EpochMs, median: z.number().nonnegative(), rounds: z.number().int().nonnegative() })).min(3).max(10),
});
export type CarryOver = z.infer<typeof CarryOver>;

export const PanelState = z.object({
  unreviewed: z.number().int().nonnegative(),
  lastReplay: z
    .object({
      matchId: z.string(),
      map: z.string().nullable(),
      score: z.string().nullable(),
      status: z.string(),
    })
    .nullable(),
  clips: z.array(ClipSummary).max(3),
  health: z.enum(["ok", "degraded", "down"]),
  update: z.object({
    coach: z.enum(["current", "available", "downloading", "held"]),
    openVaim: z.enum(["current", "available", "unknown"]),
    parser: z.enum(["current", "available", "waiting"]),
  }),
  /** Trainer vs match, at most two metrics. Missing or empty = too little data; the panel shows nothing. */
  carryOver: z.array(CarryOver).max(2).optional(),
});
export type PanelState = z.infer<typeof PanelState>;

// ── page → Coach ───────────────────────────────────────────────────────────

const env = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.object({ v: z.literal(BRIDGE_PROTOCOL), id: Id, type: z.literal(type), ...shape });

/** Screen area in device-independent pixels. */
export const ScreenRect = z.object({ x: z.number().int(), y: z.number().int(), width: z.number().int().positive(), height: z.number().int().positive() });
export type ScreenRect = z.infer<typeof ScreenRect>;

export const PageToCoach = z.discriminatedUnion("type", [
  env("hello", { adapterVersion: z.string(), openVaimVersion: z.string().nullable(), url: z.string() }),
  env("features", { features: FeatureMatrix }),
  env("panelOpened", {}),
  /** `over`: where the game's page is on screen, so the player opens exactly on top of it. */
  env("watchClip", { clipId: Id, over: ScreenRect.optional() }),
  env("trainClip", { clipId: Id }),
  env("runWarmup", { focus: WarmupFocus }),
  env("updateAll", {}),
  env("roundResults", { results: z.array(RoundResult) }),
  env("drills", { drills: z.array(DrillRef) }),
  env("playlists", { playlists: z.array(Playlist) }),
  /** Crosshair, aspect ratio and gun position from the game's settings; sent on start and when they change. */
  env("gameLook", { look: GameLook }),
  env("pointerLock", { locked: z.boolean() }),
  /** Reply to a CoachToPage request with the same id. */
  env("ack", { ok: z.boolean(), error: z.string().nullable(), result: z.unknown().optional() }),
  env("log", { level: z.enum(["debug", "info", "warn", "error"]), msg: z.string().max(2000) }),
]);
export type PageToCoach = z.infer<typeof PageToCoach>;

// ── Coach → page ───────────────────────────────────────────────────────────

/** How much UI motion Coach adds: full intros, short fades only, or none. */
export const UiMotion = z.enum(["full", "reduced", "off"]);
export type UiMotion = z.infer<typeof UiMotion>;

export const CoachToPage = z.discriminatedUnion("type", [
  env("panelState", { state: PanelState }),
  env("setBadge", { count: z.number().int().nonnegative() }),
  env("requestResults", { since: z.number().int().nonnegative() }),
  env("requestDrills", {}),
  env("requestPlaylists", {}),
  env("writeDrill", { drill: AiDrill }),
  env("writePlaylist", { playlist: AiPlaylist }),
  /** targetId = openVaim drill code or playlist id; the envelope id stays the request id. */
  env("deleteAiItem", { kind: z.enum(["drill", "playlist"]), targetId: z.string().min(1).max(128) }),
  env("startPlaylist", { playlistId: Id }),
  env("triggerUpdater", {}),
  env("reprobe", {}),
  /** Turns Coach's openVaim skin on or off and sets its motion level. */
  env("setSkin", { enabled: z.boolean(), motion: UiMotion }),
]);
export type CoachToPage = z.infer<typeof CoachToPage>;
