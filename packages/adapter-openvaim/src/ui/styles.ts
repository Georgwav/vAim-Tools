// Panel ("03 COACH") and Coach-button styles on top of the shared theme v2 (tokens, kit, decor). Static and small:
// only transform/opacity/clip-path animate, the intro is one-shot (gated on [data-intro]), nothing runs while hidden.
// Two variants of the host-page guard: the stock game needs id-weight !important rules; a native v2 page (which ships
// the theme itself) only needs Coach's font families set through the page's own font variable (hooks/native.ts).
import { minifyCss, NOTCH, WIPE } from "@vaim-coach/ui-theme";
import { ensureTheme } from "../theme.js";
import { nativeUi, nativeFontRule, nativeCapsRule } from "../hooks/native.js";
import { NATIVE_BUTTON_CSS } from "../hooks/lobby-button.js";

export const STYLE_ID = "vc-style";

type Family = "display" | "cond" | "body";
const FAMILY: Record<Family, string> = { display: "--vc-display", cond: "--vc-font-cond", body: "--vc-font" };
/** Coach's own surfaces (the native guard is scoped to them, so the page's own v2 screens are never touched). */
const SURFACES = ".vc-cp,.vc-rp,.vc-coach-btn";
/**
 * Host-page guard. A page may force font-family / weight / letter-spacing / text-transform and button clip-path /
 * radius on every element with !important at id weight. Coach surfaces take their look back with three id-weight
 * :is() and !important. `root` = the surface's root class (the Coach button is not inside a .vc-root).
 */
export function guard(sel: string, decls: string, root = ".vc-root"): string {
  const r = `:is(#vc-g,${root})`;
  const body = decls.split(";").filter(Boolean).map((d) => `${d}!important`).join(";");
  return `${r}${r}${r} :is(${sel}){${body}}`;
}
export function typeRule(sel: string, family: Family, weight: number, spacing: string, root = ".vc-root"): string {
  return guard(sel, `font-family:var(${FAMILY[family]});font-weight:${weight};letter-spacing:${spacing}`, root);
}
/** One type role: selector, family, weight, letter-spacing, surface root (stock guard only). */
export type TypeSpec = readonly [sel: string, family: Family, weight: number, spacing: string, root?: string];
/** The type guard for a list of roles: id-weight rules for the stock game, one font variable per role on a native page. */
export function typeRules(specs: readonly TypeSpec[], native: boolean): string {
  return specs.map(([sel, family, weight, spacing, root]) =>
    native ? nativeFontRule(sel, FAMILY[family], SURFACES, spacing) : typeRule(sel, family, weight, spacing, root)).join("");
}

const CB = ":is(#vc-g,.vc-coach-btn):is(#vc-g,.vc-coach-btn):is(#vc-g,.vc-coach-btn)";
const R3 = ":is(#vc-g,.vc-root):is(#vc-g,.vc-root):is(#vc-g,.vc-root)";
/** The kit and decor classes as ui-theme defines them. */
const KIT_TYPES: readonly TypeSpec[] = [
  [".vc-display,.vc-title,.vc-stat-num,.vc-vword", "display", 900, ".005em"],
  [".vc-num,.vc-edge-label>b,.vc-panel-head>.vc-idx", "display", 900, ".02em"],
  [".vc-cta,.vc-cta *", "display", 900, ".03em"],
  [".vc-stat-num>small", "display", 700, "0"],
  [".vc-label", "cond", 600, ".22em"],
  [".vc-kicker", "cond", 600, ".34em"],
  [".vc-edge-label", "cond", 600, ".48em"],
  [".vc-chip,.vc-badge,.vc-kbd,.vc-hex", "cond", 600, ".16em"],
  [".vc-stat-label", "cond", 600, ".24em"],
  [".vc-stat-delta", "cond", 600, ".08em"],
  [".vc-btn,.vc-btn *,.vc-btn-primary,.vc-btn-primary *,.vc-tab,.vc-seg>button", "cond", 600, ".14em"],
  [".vc-btn-text,.vc-btn-text *", "cond", 600, ".18em"],
  [".vc-blackletter", "body", 400, ".01em"],
];
/** The panel's and the Coach button's own type. */
const PANEL_TYPES: readonly TypeSpec[] = [
  [".vc-cp-ghost,.vc-cp-title,.vc-cp-map,.vc-cp-score,.vc-cp-fname,.vc-cp-big,.vc-cp-row-n,.vc-cp-row-text strong,.vc-clip-num,.vc-clip-name,.vc-clip-val", "display", 900, ".005em"],
  [".vc-cp-kick,.vc-cp-back,.vc-cp-flabel,.vc-cp-steps li", "cond", 600, ".28em"],
  [".vc-cp-fsub", "cond", 600, ".2em"],
  [".vc-cp-health", "cond", 600, ".26em"],
  [".vc-cp-sub .vc-label,.vc-cp-cta-sub", "cond", 600, ".3em"],
  [".vc-cp-sev", "cond", 600, ".2em"],
  [".vc-clip-meta .vc-label", "cond", 600, ".16em"],
  [".vc-foot-text", "cond", 600, ".16em"],
  [".vc-cp-status,.vc-cp-fline,.vc-cp-row-text small,.vc-clip-line,.vc-carry-line", "body", 500, "0"],
  [".vc-coach-label", "display", 900, ".03em", ".vc-coach-btn"],
  [".vc-badge", "cond", 600, ".04em", ".vc-coach-btn"],
];
/** Buttons whose labels are spaced caps. */
const CAPS = ".vc-btn,.vc-btn-primary,.vc-btn-text,.vc-cta,.vc-tab,.vc-seg>button";
/** The secondary buttons' notch also clips their hover wipe (a host page may drop clip-path on every button). */
const BTN_CLIP = guard(".vc-btn:not(.vc-btn-primary),.vc-seg>button", `clip-path:${NOTCH}`);
/** Base family for everything in a surface, the kit and decor classes as ui-theme defines them, and button shapes. */
export const GUARD_CSS = [
  `${R3},${R3} *{font-family:var(--vc-font)!important}`,
  guard("button", "border-radius:0"),
  guard(CAPS, "text-transform:uppercase"),
  BTN_CLIP,
  typeRules(KIT_TYPES, false),
].join("");
/** The stock game also styles the top bar's buttons (the Coach button sits in that bar). */
const STOCK_ONLY = [
  typeRules(PANEL_TYPES, false),
  guard(".vc-cp-row-btn", "clip-path:none"),
  `${CB}{font-family:var(--vc-display)!important;font-weight:900!important;font-size:19px!important;letter-spacing:.03em!important;text-transform:uppercase!important;border-radius:0!important;clip-path:none!important}`,
  `${CB}{color:var(--vc-paper)!important;background:none!important;box-shadow:none!important}`,
  `${CB}:hover{color:var(--vc-navy)!important}`,
  guard(".vc-coach-label", "display:inline;font-size:19px;text-transform:uppercase;color:inherit", ".vc-coach-btn"),
].join("");
/** A native v2 page: the font variable, letter-spacing and button caps on Coach's surfaces, nothing else. */
export const NATIVE_GUARD_CSS = nativeFontRule("", "--vc-font", SURFACES) + typeRules(KIT_TYPES, true) + typeRules(PANEL_TYPES, true)
  + nativeFontRule("", "--vc-display", ".vc-coach-btn", ".03em") + nativeCapsRule(`${CAPS},.vc-coach-label`, SURFACES) + NATIVE_BUTTON_CSS
  + `:is(#vc-g,${SURFACES}) :is(.vc-btn:not(.vc-btn-primary),.vc-seg>button){clip-path:${NOTCH}!important}`;
/** Any page: the Coach button draws its own focus ring. */
const FOCUS = `${CB}:focus-visible{outline:none!important}`;
const PART = (k: string, ms: number, at: number, ease = "var(--vc-ease)") => `animation:${k} ${ms}ms ${ease} calc(var(--vc-at,0ms) + ${at}ms) backwards`;
/** Every intro animation of the panel's own parts (for the motion gates below). */
const OWN = ".vc-cp-glow,.vc-cp-ghost,.vc-cp-title,.vc-cp-meta,.vc-cp-status,.vc-cp-health,.vc-cp-flabel,.vc-cp-fname,.vc-cp-big,.vc-cp-steps,.vc-cp-fside,.vc-cp-row-n,.vc-cp-sev,.vc-cp-sub .vc-ruler,.vc-cp-sub .vc-label,.vc-clip-acts";

// Short names inside PANEL_CSS (the in-page bundle carries the template as written).
const B = ".vc-coach-btn", CO = "var(--vc-coral)", PD = "var(--vc-paper-dim)", PF = "var(--vc-paper-faint)", FC = "var(--vc-font-cond)", DI = "var(--vc-display)",
  PA = "var(--vc-paper)", TE = "var(--vc-teal)", AM = "var(--vc-amber)", SN = "var(--vc-ease-snap)", LN = "var(--vc-line)",
  OFF = "html[data-vc-motion=off] ", RED = "html[data-vc-motion=reduced] ", UP = "text-transform:uppercase", NW = "white-space:nowrap";
// Coach button in the game's top bar: slanted dark tab, coral caret, display label, status dot, hex badge. Hover, layered
// like the kit's .vc-btn: paper wipe behind a slanted coral edge with a light sweep ahead of it, the coral foot line
// draws out, gold ticks close in on two corners, the caret tilts. Press = squeeze + white flash; open = paper fill.
// The Coach screen: full stage under the top bar, two columns over a dark scrim; header (kicker, status pill, Esc
// back), left (title, the one line, the focal number, a band of big numbers), right (weaknesses, clips, carry-over as
// hairline bands, no boxes), base (update strip, TRAIN). Intro cues come from panel-view CUES; parts start relative
// to their element's --vc-at. Re-renders after the intro, a hidden screen and the motion levels: no motion (the tiny
// status pulses stay).
const PANEL_CSS = minifyCss(`
@keyframes vc-badge-pop{0%{transform:scale(.4)}55%{transform:scale(1.35)}to{transform:none}}
${B}{position:relative;isolation:isolate;display:inline-flex!important;align-items:center;gap:8px;height:34px;margin:0 10px 0 4px;padding:0 18px 0 14px!important;border:0!important;
  background:none!important;box-shadow:none!important;cursor:pointer;color:${PA}!important;font:900 19px/1 ${DI}!important;letter-spacing:.03em!important;${UP};transition:scale 90ms var(--vc-ease)}
${B} .vc-coach-bg{position:absolute;inset:0;z-index:-1;background:#1b222d;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);box-shadow:inset 0 0 0 1px rgba(236,232,225,.14)}
${B} .vc-coach-bg::before{content:"";position:absolute;top:0;bottom:0;left:0;width:calc(100% + 56px);background:${WIPE};transform:translate3d(-100%,0,0);transition:transform 420ms var(--vc-ease)}
${B} .vc-coach-bg::after{content:"";position:absolute;left:10px;right:10px;bottom:0;height:2px;background:${CO};transform-origin:left center;transform:scaleX(.4);transition:transform 520ms ${SN}}
${B}::before,${B}::after{content:"";position:absolute;width:7px;height:7px;pointer-events:none;opacity:0;transition:opacity var(--vc-t) var(--vc-ease),translate var(--vc-t) var(--vc-ease)}
${B}::before{top:-4px;right:-3px;box-shadow:inset -1px 1px 0 var(--vc-gold);translate:-4px 4px}
${B}::after{bottom:-4px;left:-3px;box-shadow:inset 1px -1px 0 var(--vc-gold);translate:4px -4px}
${B}:is(:hover,:focus-visible)::before,${B}:is(:hover,:focus-visible)::after{opacity:1;translate:none}
${B}:hover{color:var(--vc-navy)!important}
${B}:hover .vc-coach-bg::before{transform:none}
${B}:hover .vc-coach-bg::after{transform:none}
${B}:active{scale:.96}
${B}:active .vc-coach-bg::before{--vc-wipe:#fff;transition-duration:0s}
${B}:focus-visible{outline:none}
${B}:focus-visible .vc-coach-bg{box-shadow:inset 0 0 0 1px var(--vc-gold)}
${B} .vc-coach-ico{width:16px;height:16px;flex:none;color:${CO};transition:rotate var(--vc-t) var(--vc-ease),scale var(--vc-t) var(--vc-ease)}
${B}:hover .vc-coach-ico{rotate:-8deg;scale:1.12}
${B} .vc-coach-label{position:relative;top:1px}
${B} .vc-coach-st{display:none;width:7px;height:7px;flex:none;transform:rotate(45deg);background:${TE}}
${B}[data-state] .vc-coach-st{display:block}
${B}:is([data-state=analyzing],[data-state=connecting]) .vc-coach-st{background:${AM};animation:vc-pulse 1.2s ease-in-out infinite}
${B}[data-state=offline] .vc-coach-st{background:${CO}}
${B}.is-on{color:var(--vc-navy)!important}
${B}.is-on .vc-coach-bg::before,${B}.is-on .vc-coach-bg::after{transform:none}
html[data-vc-native] ${B}{height:40px;margin:0 6px 0 0;padding:0 16px 0 14px!important;gap:7px}
html[data-vc-native] ${B} .vc-coach-bg{background:linear-gradient(180deg,#1a2532,#111a24);box-shadow:inset 0 0 0 1px rgba(255,70,85,.45),inset 0 2px 0 ${CO}}
html[data-vc-native] ${B} .vc-coach-ico{width:18px;height:18px}
@media (max-width:1440px){html[data-vc-native] ${B}{padding:0 11px 0 10px!important;gap:5px;font-size:18px!important}html[data-vc-native] ${B} .vc-badge{min-width:18px}}
body.al-training-active .vc-coach-st{animation:none!important}
${B} .vc-badge{min-width:24px;height:18px;margin-left:2px;font:600 11px/1 ${FC};color:#fff;background:${CO}}
${B} .vc-badge[hidden]{display:none}
${B} .vc-badge.is-pop{animation:vc-badge-pop var(--vc-t-slow) var(--vc-ease) both}
${OFF}${B},${OFF}${B} :is(.vc-badge,.vc-coach-ico),${OFF}${B}::before,${OFF}${B}::after,${OFF}.vc-coach-bg::before,${OFF}.vc-coach-bg::after{animation:none!important;transition:none!important}
${RED}.vc-coach-bg::before,${RED}.vc-coach-bg::after{transition-duration:1ms!important}
@media (prefers-reduced-motion:reduce){${B} .vc-badge{animation:none!important}.vc-coach-bg::before,.vc-coach-bg::after{transition-duration:1ms!important}}

.vc-panel.vc-cp{position:fixed;inset:var(--vc-cp-top,64px) 0 0 0;z-index:2147483000;overflow:hidden;outline:none;--vc-stagger:60ms;--vc-g:clamp(18px,1.8vw,34px);
  display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) minmax(380px,34vw);column-gap:clamp(28px,4vw,88px);padding:clamp(14px,2.2vh,28px) var(--vc-g) 0;
  background:radial-gradient(60% 70% at 8% 0,rgba(255,70,85,.13),transparent 70%),linear-gradient(112deg,transparent 61%,rgba(255,70,85,.06) 0 61.5%,transparent 0),linear-gradient(90deg,#080b12 30%,rgba(10,14,21,.985) 66%,rgba(13,19,28,.975));contain:layout paint}
.vc-cp[hidden]{display:none}
.vc-cp>*{position:relative}
.vc-cp>.vc-cp-glow,.vc-cp>.vc-cp-ghost{position:absolute;pointer-events:none}
.vc-cp-glow{left:0;top:0;bottom:0;width:4px;background:${CO};transform-origin:top center}
.vc-cp-ghost{right:-1vw;bottom:-3.2vw;font:900 24vw/.8 ${DI};color:rgba(236,232,225,.03);${NW}}
.vc-cp-ghost::before{content:"COACH"}
.vc-cp[data-mode=offline] .vc-cp-ghost{color:rgba(255,70,85,.05)}

.vc-cp-head{grid-column:1/-1;display:flex;align-items:center;gap:22px;padding-bottom:12px;box-shadow:inset 0 -1px 0 ${LN}}
.vc-cp-kick{font:600 11px/1 ${FC};letter-spacing:.3em;${UP};color:${PD}}
.vc-cp-kick b{color:${CO};font-weight:600}
.vc-cp-health{margin-left:auto;display:inline-flex;align-items:center;gap:10px;height:30px;padding:0 14px 0 12px;font:600 11px/1 ${FC};letter-spacing:.26em;${UP};color:${TE};box-shadow:inset 0 0 0 1px var(--vc-line-2);clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px)}
.vc-cp-health[data-health=degraded]{color:${AM}}
.vc-cp:is([data-mode=analyzing],[data-mode=connecting]) .vc-cp-health{color:${AM}}
.vc-cp:is([data-mode=analyzing],[data-mode=connecting]) .vc-cp-health .vc-dot{background:${AM};animation:vc-pulse 1.2s ease-in-out infinite}
.vc-cp[data-mode=offline] .vc-cp-health{color:${CO}}
.vc-cp-back{display:inline-flex;align-items:center;gap:8px;font:600 10px/1 ${FC};letter-spacing:.24em;${UP};color:${PF}}
.vc-close{margin-right:-8px;font:400 26px/1 var(--vc-font)}

.vc-cp-main{grid-column:1;display:flex;flex-direction:column;min-height:0;padding-top:clamp(10px,2.4vh,30px)}
.vc-cp-title{--vc-fs:clamp(96px,10.5vw,196px);margin:0;line-height:.78;color:${PA}}
.vc-cp-meta{display:flex;align-items:center;gap:16px;margin-top:clamp(10px,1.6vh,18px)}
.vc-cp-map,.vc-cp-score{font:900 clamp(28px,2.4vw,40px)/1 ${DI};${UP};color:${PA}}
.vc-cp-score{color:${PD}}
.vc-cp-status{margin:8px 0 0;max-width:40em;font:500 clamp(14px,1vw,17px)/1.35 var(--vc-font);color:${PD}}
.vc-cp-focus{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:end;justify-items:start;column-gap:clamp(20px,2.4vw,48px);margin-top:clamp(14px,4vh,52px)}
.vc-cp-focus>.vc-cp-flabel{grid-column:1/-1;margin-bottom:14px}
.vc-cp-fside{display:grid;justify-items:start;gap:10px;max-width:460px;padding-bottom:6px}
.vc-cp-fline{margin:0;font:500 15px/1.4 var(--vc-font);color:${PD}}
.vc-cp-fwatch{margin-top:6px;min-height:40px}
.vc-cp-flabel{display:flex;align-items:center;gap:10px;font:600 11px/1 ${FC};letter-spacing:.32em;${UP};color:${CO}}
.vc-cp-flabel::before{content:"";width:28px;height:2px;background:currentColor}
.vc-cp-fname{font:900 clamp(30px,2.8vw,52px)/.9 ${DI};${UP};color:${PA}}
.vc-cp-big{display:flex;align-items:flex-start;font:900 clamp(120px,13vw,250px)/.78 ${DI};color:#fff}
.vc-cp-big small{margin:.04em 0 0 .04em;font-size:.3em;line-height:1;color:${CO}}
.vc-cp-fsub{font:600 13px/1 ${FC};letter-spacing:.2em;${UP};color:${PD}}
.vc-cp-fword{font-size:clamp(84px,8.4vw,160px);line-height:.8;color:${PD}}
.vc-cp-focus[data-mode=offline] :is(.vc-cp-fword,.vc-cp-flabel){color:${CO}}
.vc-cp-focus:is([data-mode=analyzing],[data-mode=connecting],[data-mode=waiting]) .vc-cp-flabel{color:${AM}}
.vc-cp-focus[data-mode=analyzing] .vc-cp-fname{font-size:clamp(84px,8.4vw,160px);line-height:.8;color:${AM}}
.vc-cp-steps{grid-column:1/-1;display:flex;gap:6px;margin:18px 0 0;padding:0;list-style:none}
.vc-cp-steps li{display:grid;gap:8px;width:clamp(84px,7vw,128px);font:600 10px/1 ${FC};letter-spacing:.22em;${UP};color:${PF}}
.vc-cp-steps li::before{content:"";height:4px;background:var(--vc-line-2)}
.vc-cp-steps [data-step=done]{color:${PD}}.vc-cp-steps [data-step=done]::before{background:${TE}}
.vc-cp-steps [data-step=now]{color:${AM}}.vc-cp-steps [data-step=now]::before{background:${AM};animation:vc-pulse 1.2s ease-in-out infinite}
.vc-cp-stats{display:flex;flex-wrap:wrap;gap:0;margin-top:auto;padding:18px 0 clamp(14px,2.4vh,28px)}
.vc-cp-stat{gap:6px;min-width:0;padding:0 clamp(18px,2vw,40px);box-shadow:inset 1px 0 0 ${LN}}
.vc-cp-stat:first-child{padding-left:0;box-shadow:none}
.vc-cp-stat .vc-stat-num{--vc-fs:clamp(44px,3.6vw,68px);${NW}}
.vc-cp-stat .vc-stat-num>small{font-size:.44em}
.vc-cp-stat[data-tone=down] .vc-stat-num{color:#fff}
.vc-cp-stat .vc-stat-delta{font-size:11px;${NW};color:${PD}}
.vc-cp-stat .vc-stat-delta:is(.is-up,.is-down){color:var(--vc-tone)}
.vc-cp [data-tone=up],.vc-carry[data-trend=better]{--vc-tone:${TE}}.vc-cp [data-tone=down],.vc-carry[data-trend=worse]{--vc-tone:${CO}}

.vc-cp-side{grid-column:2;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:10px;padding:clamp(14px,2.6vh,32px) 4px 18px 0}
.vc-cp-sub{display:flex;align-items:center;gap:12px;margin-top:8px}
.vc-cp-sub .vc-label{margin:0;font-size:10px;letter-spacing:.3em;${NW};color:${PA}}
.vc-cp-sub .vc-ruler{flex:1;height:8px;color:var(--vc-line-2)}
.vc-cp-list,.vc-cp-clips{margin:0;padding:0;list-style:none;display:grid}
.vc-cp-row-btn,.vc-clip{position:relative;box-shadow:inset 0 -1px 0 ${LN}}
.vc-cp-row-btn{display:grid;grid-template-columns:44px 1fr auto;align-items:center;gap:14px;width:100%;min-height:58px;padding:6px 8px 6px 0;border:0;cursor:pointer;text-align:left;font:inherit;color:inherit;background:none;
  transition:background-color var(--vc-t-fast) linear,translate var(--vc-t) var(--vc-ease)}
.vc-cp-row-btn::before,.vc-clip::before{content:"";position:absolute;left:-12px;top:8px;bottom:8px;width:3px;background:${CO};transform:scaleY(0);transition:transform var(--vc-t) var(--vc-ease)}
.vc-cp-how .vc-cp-row-btn{cursor:default;min-height:72px}.vc-cp-how .vc-cp-row-n{color:${PF}}
.vc-cp-row-btn:not(li):hover{background:rgba(236,232,225,.05);translate:6px 0}
.vc-cp-row-btn:is(:hover,:focus-visible)::before,.vc-clip:hover::before,.vc-clip[data-outcome=lost]:first-child::before{transform:none}
.vc-cp-row-btn:focus-visible{outline:none;box-shadow:inset 0 0 0 1px var(--vc-gold)}
.vc-cp-row-n{font:900 46px/.8 ${DI};color:${CO};text-align:center}
.vc-cp-row-text{min-width:0}
.vc-cp-row-text strong{display:block;font:900 24px/1 ${DI};${UP};color:${PA}}
.vc-cp-row-text small{display:block;margin-top:4px;font:500 12px/1.2 var(--vc-font);color:${PD};${NW};overflow:hidden;text-overflow:ellipsis}
.vc-cp-sev{height:18px;padding:0 9px;font-size:9px;letter-spacing:.2em}
.vc-clip{display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;column-gap:14px;row-gap:8px;padding:12px 0}
.vc-clip-num{font:900 30px/.8 ${DI};color:${PF};text-align:center}
.vc-clip-meta{display:flex;align-items:center;gap:10px;min-width:0}
.vc-clip-name{font:900 24px/1 ${DI};${UP};color:${PA};${NW}}
.vc-clip-meta .vc-label{font-size:10px;letter-spacing:.16em;${NW};color:${PD}}
.vc-clip-val{font:900 40px/.8 ${DI};color:#fff}
.vc-clip-out{height:16px;padding:0 7px;font-size:8px;letter-spacing:.16em}
.vc-clip[data-outcome=lost] .vc-clip-out{color:#fff;background:${CO}}
.vc-clip[data-outcome=won] .vc-clip-out{color:var(--vc-navy);background:${TE}}
.vc-clip[data-outcome=traded] .vc-clip-out{color:var(--vc-navy);background:var(--vc-gold)}
.vc-clip-line{margin:5px 0 0;font:500 12px/1.35 var(--vc-font);color:${PD};${NW};overflow:hidden;text-overflow:ellipsis}
.vc-clip-acts{grid-column:2/-1;display:flex;gap:8px}
.vc-cp :is(.vc-clip,.vc-foot) .vc-btn-primary{min-height:30px;padding:0 14px 0 26px;font-size:11px}
.vc-carry{display:grid;gap:8px;padding:10px 0 14px;box-shadow:inset 0 -1px 0 ${LN}}
.vc-carry-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.vc-carry-head .vc-label{font-size:10px;color:${PA}}
.vc-carry-line{margin:0;font:500 13px/1.35 var(--vc-font);color:${PD}}
.vc-carry svg{display:block;width:100%;height:44px}
.vc-cp .vc-bar{fill:rgba(236,232,225,.22)}
.vc-cp .vc-recent{fill:rgba(236,232,225,.035)}
.vc-cp polyline.vc-trend{fill:none;stroke:var(--vc-tone,${PA});stroke-width:1.5;vector-effect:non-scaling-stroke}.vc-cp circle.vc-trend{fill:var(--vc-tone,${PA})}

.vc-cp-base{grid-column:1/-1;display:flex;align-items:center;gap:24px;padding:14px 0 clamp(14px,2.4vh,26px);box-shadow:inset 0 1px 0 ${LN}}
.vc-foot{flex:1;display:flex;align-items:center;gap:10px;min-width:0}
.vc-foot-mark{flex:none;width:6px;height:6px;transform:rotate(45deg);background:${TE}}
.vc-foot[data-update=pending] .vc-foot-mark{background:${CO}}
.vc-foot-text{font:600 10px/1.3 ${FC};letter-spacing:.16em;${UP};color:${PF}}
.vc-foot[data-update=pending] .vc-foot-text{color:${PA}}
.vc-cp-train{display:flex;align-items:center;gap:18px}
.vc-cp-cta-sub{font-size:9px;letter-spacing:.3em;color:${PF}}
.vc-cp-cta{width:clamp(280px,22vw,420px);min-height:62px;font-size:34px;letter-spacing:.03em}
.vc-cp:is([data-mode=offline],[data-mode=connecting]) .vc-cp-train{opacity:.5}

@keyframes vc-cp-in{from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0)}}
@keyframes vc-cp-line{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.vc-cp[data-intro].vc-in{${PART("vc-cp-in", 460, 0, SN)}}
.vc-cp[data-intro].vc-in .vc-cp-glow{${PART("vc-wipe-down", 520, 160, SN)}}
.vc-cp[data-intro].vc-in .vc-cp-ghost{${PART("vc-from-right", 1100, 120)}}
.vc-cp-head.vc-in{${PART("vc-fade", 300, 0, "linear")}}
.vc-cp-head.vc-in .vc-cp-health{${PART("vc-from-right", 420, 120)}}
.vc-cp-hero.vc-in .vc-cp-title{${PART("vc-wipe", 520, 0, SN)}}
.vc-cp-hero.vc-in .vc-cp-meta{${PART("vc-from-left", 420, 200)}}
.vc-cp-hero.vc-in .vc-cp-status{${PART("vc-fade", 360, 320, "linear")}}
.vc-cp-focus.vc-in .vc-cp-flabel{${PART("vc-from-left", 360, 0)}}
.vc-cp-focus.vc-in .vc-cp-fname{${PART("vc-wipe", 460, 80, SN)}}
.vc-cp-focus.vc-in :is(.vc-cp-big,.vc-cp-steps){${PART("vc-drop", 520, 180, "var(--vc-ease-drop)")}}
.vc-cp-focus.vc-in .vc-cp-fside{${PART("vc-from-left", 420, 260)}}
.vc-cp-stat.vc-in{${PART("vc-rise", 460, 0)}}
.vc-cp-sub.vc-in .vc-label{${PART("vc-from-left", 360, 0)}}
.vc-cp-sub.vc-in .vc-ruler{transform-origin:left center;${PART("vc-grow-x", 640, 80, SN)}}
:is(.vc-cp-row,.vc-clip,.vc-carry).vc-in{${PART("vc-from-right", 420, 0)}}
.vc-cp-how>.vc-in{${PART("vc-from-right", 420, 0)}}
.vc-cp-row.vc-in .vc-cp-row-n{${PART("vc-drop", 380, 140, "var(--vc-ease-drop)")}}
.vc-cp-row.vc-in .vc-cp-sev{${PART("vc-flash", 420, 260)}}
.vc-clip.vc-in .vc-clip-acts{${PART("vc-fade", 300, 260, "linear")}}
.vc-foot.vc-in{${PART("vc-fade", 300, 0, "linear")}}
.vc-cp-cta-sub.vc-in{${PART("vc-fade", 300, 0, "linear")}}

.vc-cp:not([data-intro]),.vc-cp:not([data-intro]) :is(.vc-in,.vc-in>*,.vc-in .vc-p-frame,${OWN}),.vc-cp:not([data-intro]) .vc-in::before,.vc-cp:not([data-intro]) .vc-in::after{animation:none!important}
${RED}.vc-cp :is(${OWN}),${RED}.vc-cp{animation-name:vc-fade!important;animation-duration:var(--vc-t-fast)!important;animation-delay:0ms!important}
${OFF}:is(.vc-cp,.vc-cp *){animation:none!important}
@media (prefers-reduced-motion:reduce){:is(.vc-cp,.vc-cp *){animation:none!important}}
@media (max-width:1440px){.vc-panel.vc-cp{grid-template-columns:minmax(0,1fr) minmax(360px,40vw)}.vc-cp-back{display:none}}
`);

/** The stock game's stylesheet (id-weight guard) and a native v2 page's (font variables only). */
export const CSS = GUARD_CSS + STOCK_ONLY + FOCUS + PANEL_CSS;
export const NATIVE_CSS = NATIVE_GUARD_CSS + FOCUS + PANEL_CSS;

/** Adds the theme (stock pages only) and Coach's styles once; switches the variant if the page turned native since. */
export function ensureStyles(doc: Document = document): void {
  ensureTheme(doc);
  const css = nativeUi(doc) ? NATIVE_CSS : CSS;
  const have = doc.getElementById(STYLE_ID);
  if (have) { if (have.textContent !== css) have.textContent = css; return; }
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = css;
  (doc.head ?? doc.documentElement).appendChild(style);
}
