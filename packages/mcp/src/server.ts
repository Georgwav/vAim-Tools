/**
 * stdio MCP server (ARCHITECTURE §10). No logic: every tool is the contracts
 * MCP_TOOLS entry, forwarded to Coach's Local API. When Coach is down, reads use
 * the read-only DB and writes are queued to the inbox. Every answer is compact
 * JSON parsed with the tool's output schema.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MCP_TOOLS, type ErrorCode, type McpToolName } from "@vaim-coach/contracts";
import type { CoachPaths, Logger } from "@vaim-coach/coach/data";
import { z, ZodError } from "zod";
import { callLocalApi } from "./client.js";
import { CoachOfflineError, queueWrite, readOffline } from "./offline.js";

export const SERVER_NAME = "vaim-coach";

const DESCRIPTIONS: Record<McpToolName, string> = {
  get_profile_summary: "Aim profile: replay and engagement counts, metrics vs baseline, crosshair bias, most frequent weaknesses, last training time.",
  analyze_replay: 'Analyse a VALORANT replay (.vrf path, or "latest" from the Demos folder). Returns status and the WeaknessReport with the top 3 clips when done.',
  list_clips: "List top clips (worst engagements) by review status, newest match first.",
  get_clip: "One clip with its full note.",
  mark_clip_reviewed: "Mark a clip reviewed, with an optional note.",
  list_drills: "Drills in openVaim (the user's and Coach's `AI · ` ones). Only Coach's own when openVaim or Coach is not running.",
  create_drill: "Create an `AI · ` drill in openVaim from a template.",
  create_playlist: "Create an `AI · ` playlist in openVaim. Name without the prefix; Coach adds it.",
  create_warmup: "Build the 'in-game gap' warmup playlist from the current top weaknesses (or a given focus).",
  start_playlist: "Start a playlist in openVaim.",
  train_fight:
    "'Train this' on one fight: rebuilds it as an `AI · ` drill on the same map (else a drill for the clip's weakness), puts it in the `AI · Train this` playlist (3 rounds) and starts it in openVaim. Give clipId (from list_clips), or matchId and engagementId. Returns the playlist id, the drill codes and whether it started.",
  train_deaths:
    "'All my deaths': every death of a match (matchId from list_clips or analyze_replay) as an `AI · ` drill, in order, 2 rounds each, in the `AI · My deaths` playlist, started in openVaim. Returns the playlist id, the drill codes and whether it started.",
  get_training_results: "openVaim round results since a time (epoch ms), newest last.",
};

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
  const server = new McpServer({ name: SERVER_NAME, version: opts.version ?? "0.1.0" });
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
  return server;
}
