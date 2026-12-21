/**
 * stdio MCP server (ARCHITECTURE §10). No logic: every tool is the contracts
 * MCP_TOOLS entry, forwarded to Coach's Local API. When Coach is down, reads use
 * the read-only DB and writes are queued to the inbox. Every answer is compact
 * JSON parsed with the tool's output schema.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MCP_SERVER_NAME, MCP_TOOLS, type ErrorCode, type McpToolName } from "@vaim-coach/contracts";
import type { CoachPaths, Logger } from "@vaim-coach/coach/data";
import { z, ZodError } from "zod";
import { callLocalApi } from "./client.js";
import { CoachOfflineError, queueWrite, readOffline } from "./offline.js";

export const SERVER_NAME = MCP_SERVER_NAME;

const DESCRIPTIONS: Record<McpToolName, string> = {
  get_profile_summary:
    "Start here. The player's aim profile from their VALORANT replays: replay and fight counts, each aim metric vs their own baseline, crosshair bias, most frequent weaknesses (topWeaknesses, worst first) and when they last trained. replays = 0 means nothing analysed yet: call analyze_replay \"latest\".",
  analyze_replay:
    'Analyse a VALORANT replay: a .vrf path, or "latest" for the newest one in the Demos folder. Waits up to ~20 s; answers the replay status and, when done, the WeaknessReport with the 3 worst fights (clips). Status "waiting for parser" means this VALORANT patch is not supported yet.',
  list_clips:
    "The worst fights (clips) from analysed matches, newest match first. Each has id, matchId, round and time, enemy agent, weapon, the dominant weakness metric and a one-line description. Default: unreviewed only; status \"all\" for every clip.",
  get_clip: "One clip (fight) by id, with its full review note.",
  mark_clip_reviewed: "Mark a clip reviewed once the player has watched or trained it, with an optional note.",
  list_drills: "Drills in openVaim (the player's own and Coach's `AI · ` ones). Only Coach's own when openVaim or Coach is not running.",
  create_drill:
    "Create one `AI · ` drill in openVaim from a template: pre_aim_map (crosshair placement, head level), micro_flick (flick error, overshoot, settle time), counter_strafe (shooting while moving), hold_swing (slow first shot), calibration_flicks, anti_flash. Answers the drill id; it is not started (put it in a playlist).",
  create_playlist:
    "Create an `AI · ` playlist in openVaim from drill steps (e.g. drills from create_drill). Name without the prefix; Coach adds it. Answers the playlist id for start_playlist.",
  create_warmup:
    "Build the 'in-game gap' warmup playlist from the player's current top weaknesses (or one metric as focus). Answers the playlist; start it with start_playlist.",
  start_playlist: "Start a playlist in openVaim (by id from create_playlist, create_warmup or train_fight). openVaim must be open through Coach; otherwise it is queued.",
  train_fight:
    "'Train this' on one fight: rebuilds it as an `AI · ` drill on the same map (else a drill for the clip's weakness), puts it in the `AI · Train this` playlist (3 rounds) and starts it in openVaim. Give clipId (from list_clips), or matchId and engagementId. Returns the playlist id, the drill codes and whether it started.",
  train_deaths:
    "'All my deaths': every death of a match (matchId from list_clips or analyze_replay) as an `AI · ` drill, in order, 2 rounds each, in the `AI · My deaths` playlist, started in openVaim. Returns the playlist id, the drill codes and whether it started.",
  get_training_results: "openVaim round results since a time (epoch ms), newest last. Use it to check progress after training.",
};

/** Sent to Claude at connect: how to answer "get my data and build me a drill for what I have to fix in my aim". */
export const INSTRUCTIONS = `vaim-coach is the player's local aim coach for VALORANT and openVaim (an aim trainer). Data comes from their own replays; everything stays on their PC.

When they ask what to fix in their aim, or for a drill:
1. get_profile_summary. If replays is 0 or there are no clips, call analyze_replay with path "latest".
2. Pick the top weakness (topWeaknesses[0], or the metric furthest from baseline).
3. list_clips and take the worst clip with that weakness as dominant (rank 1 is the worst fight of its match; prefer the newest match).
4. train_fight with that clipId: it builds the drill and starts it in openVaim. If it can't rebuild the fight, create_warmup with focus = that metric, then start_playlist with the playlist id.
5. Answer in 2-3 short lines: what to fix (plain words, one number), which drill is now running, one cue to focus on. No tables, no metric names.

Tools never need code or files from the player. If Coach is not running, writes are queued and run when Coach starts: tell them to open Coach and openVaim. If a tool says openVaim is not attached, tell them to open openVaim from Coach. Only use \`AI · \` drills and playlists; never touch the player's own.`;

const text = (v: unknown, isError = false): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(v) }], ...(isError ? { isError } : {}) });
const fail = (code: ErrorCode, message: string) => text({ error: { code, message } }, true);

export interface VaimServerOptions {
  paths: CoachPaths;
  log: Logger;
  version?: string;
}

/** Runs one tool: Local API first, then the offline path. Never throws. */
export async function runTool(opts: VaimServerOptions, tool: McpToolName, rawArgs: unknown): Promise<CallToolResult> {
  const spec = MCP_TOOLS[tool];
  const { paths, log } = opts;
  try {
    const input: unknown = spec.input.parse(rawArgs ?? {});
    const res = await callLocalApi(paths.apiJson, tool, input);

    if (res.kind === "ok") return text(spec.output.parse(res.body));

    if (res.kind === "error") {
      // Coach is up but openVaim isn't attached: Coach applies queued writes when it attaches.
      if (spec.write && res.error.code === "feature_unavailable") return text(spec.output.parse(await queued(paths, tool, input)));
      log.warn("tool error", { tool, status: res.status, code: res.error.code });
      return fail(res.error.code, res.error.message);
    }

    log.info("coach offline", { tool, reason: res.reason });
    if (spec.write) return text(spec.output.parse(await queued(paths, tool, input)));
    return text(await readOffline(paths, log, tool, input));
  } catch (e) {
    if (e instanceof ZodError) return fail("bad_request", z.prettifyError(e));
    if (e instanceof CoachOfflineError) return fail("coach_offline", e.message);
    if (e instanceof Error && e.name === "NotFoundError") return fail("not_found", e.message);
    log.error("tool failed", { tool, error: e instanceof Error ? e.message : String(e) });
    return fail("internal", e instanceof Error ? e.message : "internal error");
  }
}

async function queued(paths: CoachPaths, tool: McpToolName, input: unknown) {
  const ack = await queueWrite(paths, tool, input);
  if (tool === "create_warmup") return { ...ack, playlist: null };
  if (tool === "train_fight" || tool === "train_deaths") return { ...ack, drills: [], started: false };
  return ack;
}

export function createVaimServer(opts: VaimServerOptions): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: opts.version ?? "0.1.0" }, { instructions: INSTRUCTIONS });
  for (const tool of Object.keys(MCP_TOOLS) as McpToolName[]) {
    const spec = MCP_TOOLS[tool];
    server.registerTool(
      tool,
      {
        description: DESCRIPTIONS[tool],
        inputSchema: spec.input,
        annotations: { readOnlyHint: !spec.write, openWorldHint: false },
      },
      (args: unknown) => runTool(opts, tool, args),
    );
  }
  server.registerPrompt(
    "fix_my_aim",
    {
      title: "Fix my aim",
      description: "Read my replay data, find what to fix in my aim and start a drill for it in openVaim.",
    },
    () => ({
      messages: [{ role: "user", content: { type: "text", text: `Get my vaim-coach data and build me a drill for what I have to fix in my aim, then start it in openVaim.\n\n${INSTRUCTIONS}` } }],
    }),
  );
  return server;
}
