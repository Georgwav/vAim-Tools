// openVaim's theme variables remapped to Coach tokens, plus global type/scrollbar/focus/control polish. Owner: skin-lobby.
//
// openVaim's theme (theme-esports.css) scopes its rules as `html[data-aim-local]:not(#es) body …` (1 id) and uses
// !important a lot. Ours carry one more id (`:not(#vc)`) and the skin attribute, so they win on specificity alone;
// !important is only used where openVaim's own rule is !important. Every rule is gated on html[data-vc-skin]:
// removing the attribute (or the <style>) gives openVaim its own look back, and a selector that stops matching
// just does nothing.

import { NOTCH, NOTCH_EDGE } from "@vaim-coach/ui-theme";

/** Prefix for every skin rule on openVaim's pages: beats `html[data-aim-local]:not(#es) body` by one id. */
export const S = "html[data-vc-skin][data-aim-local]:not(#vc):not(#es) body";
/** Root scope for custom properties (beats openVaim's `:root` / `:root[data-aim-local]`). */
export const R = "html[data-vc-skin][data-aim-local]:not(#vc)";

/*
 * The button family of the design system (ui-theme kit: .vc-cta / .vc-btn / .vc-seg / .vc-tab), written for openVaim's
 * own elements, which we can't give children or classes. Each builder returns full rules for a selector list.
 * openVaim forces transform:none / clip-path / letter-spacing with !important, so press and hover move with the
 * individual `scale` / `translate` properties and the shape rules carry !important.
 */
const TR = (...p: string[]) => p.map((x) => `${x} var(--vc-t) var(--vc-ease)`).join(",");
const BTN_TYPE = "font-family:var(--vc-font)!important;font-style:normal!important;font-weight:700!important;text-transform:uppercase!important;filter:none!important";
/** Inner hairline frame 4px inside a coral bar: two inset rings (bar color, then the hairline). */
const RING = (bar: string, line: string) => `inset 0 0 0 4px ${bar},inset 0 0 0 5px ${line}`;

/**
 * Primary CTA, the FIND MATCH bar: flat coral rectangle; hover lightens it and draws the inner hairline frame;
 * press compresses it. `sel` is relative to S (rules are nested in it). The light sweep lives on a pseudo where the
 * element has one free (see lobby.ts .es-ml-go).
 */
export const cta = (sel: string) => `
${S}{${sel}{background:var(--vc-coral)!important;color:#fff!important;border:0!important;border-radius:0!important;clip-path:none!important;
 box-shadow:${RING("var(--vc-coral)", "rgba(255,255,255,0)")}!important;${BTN_TYPE};letter-spacing:.1em!important;
 transition:background-color var(--vc-t-fast) linear,${TR("box-shadow", "scale", "translate")}!important;
 &:hover{background:#ff5865!important;box-shadow:${RING("#ff5865", "rgba(255,255,255,.75)")}!important}
 &:active{scale:.97 .94}
 &:focus-visible{outline:none!important;box-shadow:${RING("var(--vc-coral)", "#fff")}!important}
 &:is(:disabled,[aria-disabled=true]){background:var(--vc-navy-3)!important;color:var(--vc-paper-faint)!important;box-shadow:none!important}
}}`;

/** Secondary: notched hairline outline (drawn, not bordered); hover brightens the edge and washes the fill. `sel` relative to S. */
export const secondary = (sel: string) => `
${S}{${sel}{--vc-edge:var(--vc-line-2);background:${NOTCH_EDGE},transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;
 clip-path:${NOTCH}!important;color:var(--vc-paper)!important;${BTN_TYPE};font-weight:600!important;letter-spacing:.1em!important;
 transition:background-color var(--vc-t-fast) linear,color var(--vc-t-fast) linear,${TR("scale", "translate")}!important;
 &:hover{--vc-edge:rgba(236,232,225,.62);background-color:rgba(236,232,225,.07)!important;color:#fff!important}
 &:active{scale:.96}
 &:focus-visible{--vc-edge:var(--vc-gold);outline:none!important}
}}`;

/** Segmented control: notched hairline well; the selected option (`on`, a compound like `.is-on`) is a notched paper block. */
export const segmented = (wrap: string, on: string) => `
${S}{${wrap}{--vc-edge:var(--vc-line-2);gap:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:${NOTCH_EDGE},transparent!important;clip-path:none!important;
 button{border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;color:var(--vc-paper-dim)!important;clip-path:${NOTCH}!important;
  font-family:var(--vc-font)!important;text-transform:uppercase!important;letter-spacing:.12em!important;transition:background-color var(--vc-t-fast) linear,color var(--vc-t-fast) linear,${TR("scale")}!important}
 button:hover{color:var(--vc-paper)!important;background:rgba(236,232,225,.06)!important}
 button:active{scale:.95}
 button:is(${on}){background:var(--vc-paper)!important;color:var(--vc-navy)!important}
}}`;

export const BASE_CSS = `
${R}{
--es-bg:var(--vc-navy);--es-panel:var(--vc-navy-2);--es-raised:var(--vc-navy-3);--es-raised-2:#283849;
--es-line:rgba(236,232,225,.1);--es-line-2:rgba(236,232,225,.2);
--es-text:var(--vc-paper);--es-soft:rgba(236,232,225,.84);--es-muted:var(--vc-paper-dim);--es-dim:var(--vc-paper-faint);
--es-red:var(--vc-coral);--es-red-2:#ff5f6c;--es-red-d:var(--vc-coral-d);--es-red-wash:rgba(255,70,85,.14);
--es-green:var(--vc-teal);--es-head:var(--vc-font);
--es-ease:var(--vc-ease);--es-glass:rgba(15,25,35,.94);--es-glass-blur:none;--es-glass-edge:var(--vc-line-2);
--local-font:var(--vc-font);--local-accent:var(--vc-coral);--aim-focus:var(--vc-paper);
--vc-sk-chrome:#0b131b;--vc-sk-deep:#0a1219;--vc-sk-wash:rgba(255,70,85,.12);
--vc-sk-stripes:repeating-linear-gradient(-55deg,var(--vc-gold) 0 3px,transparent 3px 9px);
color-scheme:dark;accent-color:var(--vc-coral)}
${S} :is(.hall-root,.hall-portal,.al-studio-shell),${S} :is(.hall-root,.hall-portal).hall-light{
--h-font:var(--vc-font);--h-bg:var(--vc-navy);--h-panel:var(--vc-navy-2);--h-surface:var(--vc-navy-3);--h-surface-soft:rgba(31,45,58,.6);
--h-chrome:var(--vc-sk-chrome);--h-chrome-2:var(--vc-navy-2);--h-chrome-line:var(--vc-line);--h-topnav:var(--vc-sk-chrome);
--h-border:var(--vc-line);--h-rule:var(--vc-line-2);--h-row-active:#283849;--h-row-hover:var(--vc-navy-3);
--h-text:var(--vc-paper);--h-text-soft:rgba(236,232,225,.84);--h-text-muted:var(--vc-paper-dim);--h-text-author:rgba(236,232,225,.84);
--h-accent:var(--vc-coral);--h-accent-mid:var(--vc-coral-d);--h-accent-deep:#7d1f2a;--h-danger:var(--vc-coral);
--h-tone-warm:var(--vc-coral);--h-tone-cool:var(--vc-paper);--h-tone-deep:#ff5f6c}
html[data-vc-skin]:not(#vc) body{font-family:var(--vc-font)!important;color:var(--vc-paper);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
${S}{background:var(--vc-navy)!important}
html[data-vc-skin] ::selection{background:var(--vc-coral);color:#fff}
${S} :is(h1,h2,h3,.hall-tab,.hall-brand){letter-spacing:.03em}

/* scrollbars: openVaim's own '* { scrollbar-color: var(--es-line-2) … }' picks up the remap above (no universal rule here) */
html[data-vc-skin][data-aim-local]:not(#vc){scrollbar-color:rgba(236,232,225,.24) var(--vc-navy)}

/* focus: a paper hairline one step outside the control, never on mouse click */
${S} :is(button,a,input,select,textarea,[tabindex]):focus-visible{outline:1px solid var(--vc-paper)!important;outline-offset:2px!important}
${S} :is(button,a,[role=button]):focus:not(:focus-visible){outline:none}

/* text fields: navy well, hairline frame, coral edge on focus */
${S} :is(input[type=text],input[type=search],input[type=number],input:not([type]),select,textarea):not(.hall-scene-import-file){
caret-color:var(--vc-coral);transition:border-color var(--vc-t-fast) var(--vc-ease),background-color var(--vc-t-fast) var(--vc-ease)}
${S} :is(input,textarea)::placeholder{color:var(--vc-paper-faint);letter-spacing:.02em}
${S} input[type=range]{accent-color:var(--vc-coral)}

/* openVaim's shared button classes (dialogs, results, settings); their CTA / secondary looks are in screens.ts */
${S} :is(.gw-btn,.aim-btn,.al-btn){letter-spacing:.1em!important;font-style:normal!important}
${S} :is(.gw-btn,.aim-btn,.al-btn):active{scale:.96}
html[data-vc-skin][data-vc-motion=off] :is(.gw-btn,.aim-btn,.al-btn){transition:none!important}
`;
