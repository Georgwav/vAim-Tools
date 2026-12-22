/**
 * Between vAim's main process (main.ts) and the built-in Coach (host.ts, a utility process of the game). Both halves
 * come from the same build. Page messages pass through as raw JSON and are parsed in the host (contracts PageToCoach).
 */
import type { CoachToPage, ImportPick, ScreenRect } from "@vaim-coach/contracts";
import type { ViewerPayload } from "@vaim-coach/viewer";

export interface HostInit {
  /** This folder (resources/coach): worker.mjs, mcp.mjs, pov.js. */
  dir: string;
  /** openVaim.exe: runs the MCP server for Claude and ChatGPT, and tells where the maps are. */
  exe: string;
  version: string;
  /** A test profile (the game sets VAIM_COACH_HOME and VAIM_DEMOS_DIR to folders in it): nothing else is read or changed. */
  isolated: boolean;
  /** Can Claude start this exe later? Not when the game runs from a temporary folder (portable). */
  mcp: boolean;
}

/** Things only the main process can do. */
export interface MainCalls {
  pickReplays: { args: [ImportPick]; result: string[] | null };
  showViewer: { args: [ViewerPayload]; result: null };
  showPov: { args: [url: string, key: number, over: ScreenRect | null]; result: null };
  hidePov: { args: [key: number]; result: null };
}
export type MainCall = { [K in keyof MainCalls]: { name: K; args: MainCalls[K]["args"] } }[keyof MainCalls];

export type ToHost =
  | { t: "init"; init: HostInit }
  /** A message from the adapter, as it came. */
  | { t: "page"; json: string }
  /** The page left (reload, Creator): its adapter is gone. */
  | { t: "pageGone" }
  | { t: "delivered"; n: number; ok: boolean }
  /** Replays were picked in the game (import-queue). */
  | { t: "import" }
  | { t: "answer"; n: number; ok: boolean; value: unknown }
  | { t: "povClosed"; key: number }
  | { t: "markReviewed"; n: number; req: unknown }
  | { t: "stop" };

export type ToMain =
  /** Coach runs: put the adapter into the page. */
  | { t: "ready" }
  | { t: "failed"; error: string }
  | { t: "deliver"; n: number; msg: CoachToPage }
  | ({ t: "call"; n: number } & MainCall)
  | { t: "reviewed"; n: number; ok: boolean; value: unknown };
