/**
 * In-page entry, bundled by build.mjs into an IIFE and injected over CDP
 * (Page.addScriptToEvaluateOnNewDocument). Zero deps at runtime; zod is tree-shaken
 * in only where messages are parsed. Keep it small: nothing heavy runs in the page.
 */
import { HOOKS } from "./hooks/index.js";
import { probeAll } from "./features.js";

const g = globalThis as typeof globalThis & { __vaimCoachLoaded?: boolean };
if (!g.__vaimCoachLoaded) {
  g.__vaimCoachLoaded = true;
  probeAll(HOOKS);
}
