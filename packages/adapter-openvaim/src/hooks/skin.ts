// Coach's look for openVaim's own screens. CSS only, added as one <style> in the page: openVaim's files are never
// touched (CLAUDE.md rule 1). Motion is scoped under html[data-vc-motion] and paused while a round runs (rule 6).
import type { UiMotion } from "@vaim-coach/contracts";
import type { Hook } from "./types.js";
import { guard, ok, fail } from "./types.js";
import { SKIN_CSS, watchIntro } from "./skin/index.js";
import { ensureTheme } from "../theme.js";

/** openVaim's lobby root; the skin needs it to be on a game page. */
const LOBBY_ROOT = ".hall-root";
export const SKIN_STYLE_ID = "vc-skin";
/** Stylesheet text (tests may swap it). */
let skinCss = SKIN_CSS;

export function setSkinCss(css: string): void { skinCss = css; }

/** Adds, updates or removes the skin. Never throws into the game. */
export function applySkin(enabled: boolean, motion: UiMotion, doc: Document = document): void {
  try {
    const root = doc.documentElement;
    let style = doc.getElementById(SKIN_STYLE_ID);
    if (!enabled) { style?.remove(); root.removeAttribute("data-vc-skin"); root.removeAttribute("data-vc-motion"); return; }
    ensureTheme(doc);
    if (!style) { style = doc.createElement("style"); style.id = SKIN_STYLE_ID; (doc.head ?? root).appendChild(style); }
    if (style.textContent !== skinCss) style.textContent = skinCss;
    root.setAttribute("data-vc-skin", "");
    root.setAttribute("data-vc-motion", motion);
    watchIntro(doc); // idempotent; plays the lobby intro on first load and after rounds
  } catch { /* the game keeps its own look */ }
}

export const skin: Hook = {
  feature: "skin",
  probe: () => guard(() => {
    if (!document.head) return fail("no <head> yet");
    return document.querySelector(LOBBY_ROOT) ? ok("lobby root found") : fail(`lobby root (${LOBBY_ROOT}) not on this page`);
  }),
};
