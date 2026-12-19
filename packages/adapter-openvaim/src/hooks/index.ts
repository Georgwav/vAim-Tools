import type { Hook } from "./types.js";

/** Registry of all hooks. T2 adds one file per integration point and lists it here. */
export const HOOKS: readonly Hook[] = [];

export { safeProbe, type Hook } from "./types.js";
