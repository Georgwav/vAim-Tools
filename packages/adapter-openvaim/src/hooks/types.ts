import type { Feature, ProbeResult } from "@vaim-coach/contracts";

/**
 * One integration point with openVaim. Only files in hooks/ may know openVaim
 * internals (selectors, storage keys, window globals, IPC names). CLAUDE.md rule 2.
 *
 * probe() must never throw and must be cheap: it runs on every page load.
 * A failing probe disables the feature; it never throws into the game.
 */
export interface Hook {
  readonly feature: Feature;
  probe(): ProbeResult;
}

/** Wrap a probe so an exception becomes { ok: false } instead of reaching the game. */
export function safeProbe(hook: Hook): ProbeResult {
  try {
    return hook.probe();
  } catch (err) {
    return { ok: false, detail: `probe threw: ${err instanceof Error ? err.message : String(err)}`.slice(0, 500) };
  }
}
