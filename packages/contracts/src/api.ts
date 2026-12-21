import { z } from "zod";
import { EpochMs, Id } from "./common.js";
import { FeatureMatrix } from "./bridge.js";
import { McpToolName } from "./mcp.js";

/**
 * Local API (ARCHITECTURE §1, §10). Bound to 127.0.0.1 only.
 * Auth: `Authorization: Bearer <token>` from api.json.
 * Every tool in MCP_TOOLS is `POST /v1/rpc/<tool>` with the tool input as JSON body,
 * answering the tool output (200) or ErrorBody (4xx/5xx).
 */
export const API_VERSION = "v1";
export const apiRpcPath = (tool: McpToolName) => `/${API_VERSION}/rpc/${tool}`;
export const API_HEALTH_PATH = `/${API_VERSION}/health`;

/** %APPDATA%\VaimCoach\api.json, written by Coach on start, deleted on clean exit. */
export const ApiInfo = z.object({
  port: z.number().int().min(1024).max(65535),
  token: z.string().min(32),
  pid: z.number().int().positive(),
  startedAt: EpochMs,
  version: z.string(),
});
export type ApiInfo = z.infer<typeof ApiInfo>;

export const Health = z.object({
  ok: z.literal(true),
  version: z.string(),
  openVaimAttached: z.boolean(),
  features: FeatureMatrix,
  queue: z.object({ replays: z.number().int().nonnegative(), inbox: z.number().int().nonnegative() }),
});
export type Health = z.infer<typeof Health>;

/** %APPDATA%\VaimCoach\inbox\<id>.json: a write queued while Coach was down. Applied in createdAt order on start. */
export const InboxItem = z.object({
  id: Id,
  createdAt: EpochMs,
  source: z.enum(["mcp"]),
  tool: McpToolName,
  /** Raw tool input; re-parsed with MCP_TOOLS[tool].input when applied. */
  input: z.unknown(),
});
export type InboxItem = z.infer<typeof InboxItem>;

export const InboxResult = z.object({
  id: Id,
  appliedAt: EpochMs,
  ok: z.boolean(),
  error: z.string().nullable(),
});
export type InboxResult = z.infer<typeof InboxResult>;

/** Paths under %APPDATA%\VaimCoach (ARCHITECTURE §5). Joined by the app with the platform separator. */
export const APP_DIR_NAME = "VaimCoach";
export const APP_FILES = {
  db: "coach.duckdb",
  config: "config.json",
  api: "api.json",
  inboxDir: "inbox",
  replaysDir: "replays",
  /** .vrf files the user imported from the Replays home (copies; VALORANT's Demos folder is watched in place). */
  importsDir: "imports",
  logsDir: "logs",
  undoDir: "undo",
} as const;

/** Log line format: JSON lines, rotated at 5 MB. */
export const LOG_ROTATE_BYTES = 5 * 1024 * 1024;
export const LogLine = z.object({
  t: EpochMs,
  level: z.enum(["debug", "info", "warn", "error"]),
  proc: z.string(),
  msg: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type LogLine = z.infer<typeof LogLine>;

/** "Connect to Claude": the MCP server's name in Claude's config, and what Coach did for each Claude app. */
export const MCP_SERVER_NAME = "vaim-coach";
export const ClaudeClient = z.enum(["claude-desktop", "claude-code"]);
export type ClaudeClient = z.infer<typeof ClaudeClient>;
export const ClaudeClientStatus = z.enum(["added", "updated", "already", "removed", "not_installed", "failed"]);
export type ClaudeClientStatus = z.infer<typeof ClaudeClientStatus>;
export const ClaudeConnectResult = z.object({
  ok: z.boolean(),
  /** Short plain-English line for the user. */
  message: z.string().max(400),
  clients: z.array(z.object({ client: ClaudeClient, status: ClaudeClientStatus, detail: z.string().max(400).optional() })),
});
export type ClaudeConnectResult = z.infer<typeof ClaudeConnectResult>;
