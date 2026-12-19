// Copies of the contract constants the page needs. Importing values from @vaim-coach/contracts would pull zod
// (~450 KB) into the in-page bundle; test/constants.test.ts keeps these equal to the contracts.
export const AI_PREFIX = "AI · ";
export const BRIDGE_BINDING = "__coach";
export const BRIDGE_PROTOCOL = 1;
/** Coach → page: the bridge calls window[BRIDGE_RECEIVE](msg) with a CoachToPage (apps/coach/src/bridge/inject.ts). */
export const BRIDGE_RECEIVE = "__coachReceive";
