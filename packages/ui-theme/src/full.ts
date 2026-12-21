// THEME_PAGE_CSS plus the surfaces / form controls (CONTROLS_CSS): the viewer, the showcase and the native fork UI.
// Its own module, so the in-page adapter (which only needs THEME_PAGE_CSS) never bundles the controls.
import { CONTROLS_CSS } from "./controls.js";
import { minifyCss } from "./core.js";
import { THEME_PAGE_CSS } from "./decor.js";

export const THEME_FULL_CSS = THEME_PAGE_CSS + minifyCss(CONTROLS_CSS);
