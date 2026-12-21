// Design tokens. One source for every Coach surface (in-page panel, openVaim skin, viewer windows).
// Palette and type follow the VALORANT client refs: deep navy, coral, off-white paper, gold hairlines.
// Fonts are system fonts only (Bahnschrift ships with Windows): nothing to download, nothing to license.

export const COLOR = {
  ink: "#0b0f14",
  navy: "#0f1923",
  navy2: "#16222e",
  navy3: "#1f2d3a",
  coral: "#ff4655",
  coralD: "#d93847",
  paper: "#ece8e1",
  paperDim: "rgba(236,232,225,.62)",
  paperFaint: "rgba(236,232,225,.38)",
  line: "rgba(236,232,225,.12)",
  line2: "rgba(236,232,225,.22)",
  gold: "#c8aa6e",
  teal: "#3dd5b0",
  amber: "#f5b544",
  indigo: "#6f74ff",
  violet: "#b46cff",
} as const;

export const FONT = `"Bahnschrift","DIN Next LT Pro","DIN Alternate","Segoe UI",system-ui,sans-serif`;

export const MOTION = {
  ease: "cubic-bezier(.16,1,.3,1)",
  easeSnap: "cubic-bezier(.7,0,.2,1)",
  fast: 140,
  base: 260,
  slow: 420,
  intro: 700,
  stagger: 50,
} as const;

/** Chamfer size (px) for cut corners. */
export const CUT = 10;

/**
 * Button / slot shapes from the lobby-load clip (ref 04). Written as polygons over element-level custom properties,
 * so an element can change its notch (--vc-n) or chevron depth (--vc-chev) and the shape follows.
 * (Custom properties that reference other custom properties resolve where they are declared, hence plain strings.)
 */
/** Notched: top-left and bottom-right cut by --vc-n (default 7px). Secondary buttons, toggles, segments. */
export const NOTCH = "polygon(var(--vc-n) 0,100% 0,100% calc(100% - var(--vc-n)),calc(100% - var(--vc-n)) 100%,0 100%,0 var(--vc-n))";
/** Chevron-bottom slot: flat top, pointed bottom --vc-chev deep (default 34px). */
export const CHEVRON = "polygon(0 0,100% 0,100% calc(100% - var(--vc-chev)),50% 100%,0 calc(100% - var(--vc-chev)))";

const kebab = (k: string) => k.replace(/[A-Z0-9]/g, (m) => `-${m.toLowerCase()}`);

/** CSS custom properties, all prefixed --vc- so they never clash with openVaim's own. */
export const TOKENS_CSS = `:root{${Object.entries(COLOR).map(([k, v]) => `--vc-${kebab(k)}:${v};`).join("")}`
  + `--vc-font:${FONT};`
  + `--vc-ease:${MOTION.ease};--vc-ease-snap:${MOTION.easeSnap};`
  + `--vc-t-fast:${MOTION.fast}ms;--vc-t:${MOTION.base}ms;--vc-t-slow:${MOTION.slow}ms;--vc-t-intro:${MOTION.intro}ms;--vc-stagger:${MOTION.stagger}ms;`
  + `--vc-cut:${CUT}px;--vc-n:7px;--vc-chev:34px;`
  + `--vc-chamfer:polygon(var(--vc-cut) 0,100% 0,100% calc(100% - var(--vc-cut)),calc(100% - var(--vc-cut)) 100%,0 100%,0 var(--vc-cut));`
  + `--vc-chamfer-sm:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px);`
  + `--vc-slant:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%);`
  + `}`;
