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
  [".vc-btn,.vc-btn *,.vc-tab,.vc-seg>button", "cond", 600, ".14em"],
  [".vc-btn-text,.vc-btn-text *", "cond", 600, ".18em"],
  [".vc-blackletter", "body", 400, ".01em"],
];
/** The panel's and the Coach button's own type. */
const PANEL_TYPES: readonly TypeSpec[] = [
  [".vc-cp-title,.vc-cp-map,.vc-cp-row-n,.vc-clip-num,.vc-clip-name,.vc-clip-val", "display", 900, ".005em"],
  [".vc-cp-health", "cond", 600, ".26em"],
  [".vc-cp-sub .vc-label,.vc-cp-cta-sub", "cond", 600, ".3em"],
  [".vc-cp-sev", "cond", 600, ".2em"],
  [".vc-clip-meta .vc-label,.vc-clip-what", "cond", 600, ".16em"],
  [".vc-foot-text", "cond", 600, ".16em"],
  [".vc-cp-row-text strong", "cond", 600, ".02em"],
  [".vc-cp-status,.vc-cp-row-text small,.vc-clip-line,.vc-carry-line", "body", 500, "0"],
  [".vc-coach-label", "display", 900, ".03em", ".vc-coach-btn"],
  [".vc-badge", "cond", 600, ".04em", ".vc-coach-btn"],
];
/** Buttons whose labels are spaced caps. */
const CAPS = ".vc-btn,.vc-btn-text,.vc-cta,.vc-tab,.vc-seg>button";
/** Base family for everything in a surface, the kit and decor classes as ui-theme defines them, and button shapes. */
export const GUARD_CSS = [
  `${R3},${R3} *{font-family:var(--vc-font)!important}`,
  guard("button", "border-radius:0"),
  guard(CAPS, "text-transform:uppercase"),
  guard(".vc-btn:not(.vc-btn-primary),.vc-seg>button", `clip-path:${NOTCH}`),
  typeRules(KIT_TYPES, false),
].join("");
/** The stock game also styles the top bar's buttons (the Coach button sits in that bar). */
const STOCK_ONLY = [
  typeRules(PANEL_TYPES, false),
  guard(".vc-cp-row-btn", "clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)"),
  `${CB}{font-family:var(--vc-display)!important;font-weight:900!important;font-size:19px!important;letter-spacing:.03em!important;text-transform:uppercase!important;border-radius:0!important;clip-path:none!important}`,
  `${CB}{color:var(--vc-paper)!important;background:none!important;box-shadow:none!important}`,
  `${CB}:hover{color:var(--vc-navy)!important}`,
  guard(".vc-coach-label", "display:inline;font-size:19px;text-transform:uppercase;color:inherit", ".vc-coach-btn"),
].join("");
/** A native v2 page: the font variable, letter-spacing and button caps on Coach's surfaces, nothing else. */
export const NATIVE_GUARD_CSS = nativeFontRule("", "--vc-font", SURFACES) + typeRules(KIT_TYPES, true) + typeRules(PANEL_TYPES, true)
  + nativeFontRule("", "--vc-display", ".vc-coach-btn", ".03em") + nativeCapsRule(`${CAPS},.vc-coach-label`, SURFACES) + NATIVE_BUTTON_CSS;
/** Any page: the Coach button draws its own focus ring. */
const FOCUS = `${CB}:focus-visible{outline:none!important}`;
const PART = (k: string, ms: number, at: number, ease = "var(--vc-ease)") => `animation:${k} ${ms}ms ${ease} calc(var(--vc-at,0ms) + ${at}ms) backwards`;
/** Every intro animation of the panel's own parts (for the motion gates below). */
const OWN = ".vc-cp-glow,.vc-cp-title,.vc-idx,.vc-cp-health,.vc-cp-map,.vc-cp-status,.vc-cp-trend-line,.vc-cp-trend-dot,.vc-cp-trend-area,.vc-stat-delta,.vc-cp-row-n,.vc-cp-sev,.vc-cp-sub .vc-ruler,.vc-cp-sub .vc-label,.vc-clip-num,.vc-clip-name,.vc-clip .vc-row,.vc-carry svg,.vc-foot-mark";

const PANEL_CSS = minifyCss(`
/* ---------- Coach button in the game's top bar: slanted dark tab, coral caret, display label, hex badge.
   Hover, layered like the kit's .vc-btn: paper wipe behind a slanted coral edge with a light sweep ahead of it, the
   coral foot line draws out, gold ticks close in on two corners, the caret tilts. Press = squeeze + white flash. */
@keyframes vc-badge-pop{0%{transform:scale(.4)}55%{transform:scale(1.35)}to{transform:none}}
.vc-coach-btn{position:relative;isolation:isolate;display:inline-flex!important;align-items:center;gap:8px;height:34px;margin:0 10px 0 4px;padding:0 18px 0 14px!important;border:0!important;
  background:none!important;box-shadow:none!important;cursor:pointer;color:var(--vc-paper)!important;font:900 19px/1 var(--vc-display)!important;letter-spacing:.03em!important;text-transform:uppercase;transition:scale 90ms var(--vc-ease)}
.vc-coach-btn .vc-coach-bg{position:absolute;inset:0;z-index:-1;background:#1b222d;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);box-shadow:inset 0 0 0 1px rgba(236,232,225,.14)}
.vc-coach-btn .vc-coach-bg::before{content:"";position:absolute;top:0;bottom:0;left:0;width:calc(100% + 56px);background:${WIPE};transform:translate3d(-100%,0,0);transition:transform 420ms var(--vc-ease)}
.vc-coach-btn .vc-coach-bg::after{content:"";position:absolute;left:10px;right:10px;bottom:0;height:2px;background:var(--vc-coral);transform-origin:left center;transform:scaleX(.4);transition:transform 520ms var(--vc-ease-snap)}
.vc-coach-btn::before,.vc-coach-btn::after{content:"";position:absolute;width:7px;height:7px;pointer-events:none;opacity:0;transition:opacity var(--vc-t) var(--vc-ease),translate var(--vc-t) var(--vc-ease)}
.vc-coach-btn::before{top:-4px;right:-3px;box-shadow:inset -1px 1px 0 var(--vc-gold);translate:-4px 4px}
.vc-coach-btn::after{bottom:-4px;left:-3px;box-shadow:inset 1px -1px 0 var(--vc-gold);translate:4px -4px}
.vc-coach-btn:is(:hover,:focus-visible)::before,.vc-coach-btn:is(:hover,:focus-visible)::after{opacity:1;translate:none}
.vc-coach-btn:hover{color:var(--vc-navy)!important}
.vc-coach-btn:hover .vc-coach-bg::before{transform:none}
.vc-coach-btn:hover .vc-coach-bg::after{transform:none}
.vc-coach-btn:active{scale:.96}
.vc-coach-btn:active .vc-coach-bg::before{--vc-wipe:#fff;transition-duration:0s}
.vc-coach-btn:focus-visible{outline:none}
.vc-coach-btn:focus-visible .vc-coach-bg{box-shadow:inset 0 0 0 1px var(--vc-gold)}
.vc-coach-btn .vc-coach-ico{width:16px;height:16px;flex:none;color:var(--vc-coral);transition:rotate var(--vc-t) var(--vc-ease),scale var(--vc-t) var(--vc-ease)}
.vc-coach-btn:hover .vc-coach-ico{rotate:-8deg;scale:1.12}
.vc-coach-btn .vc-coach-label{position:relative;top:1px}
.vc-coach-btn .vc-badge{min-width:24px;height:18px;margin-left:2px;font:600 11px/1 var(--vc-font-cond);color:#fff;background:var(--vc-coral)}
.vc-coach-btn .vc-badge[hidden]{display:none}
.vc-coach-btn .vc-badge.is-pop{animation:vc-badge-pop var(--vc-t-slow) var(--vc-ease) both}
html[data-vc-motion=off] .vc-coach-btn,html[data-vc-motion=off] .vc-coach-btn :is(.vc-badge,.vc-coach-ico),html[data-vc-motion=off] .vc-coach-btn::before,html[data-vc-motion=off] .vc-coach-btn::after,html[data-vc-motion=off] .vc-coach-bg::before,html[data-vc-motion=off] .vc-coach-bg::after{animation:none!important;transition:none!important}
html[data-vc-motion=reduced] .vc-coach-bg::before,html[data-vc-motion=reduced] .vc-coach-bg::after{transition-duration:1ms!important}
@media (prefers-reduced-motion:reduce){.vc-coach-btn .vc-badge{animation:none!important}.vc-coach-bg::before,.vc-coach-bg::after{transition-duration:1ms!important}}

/* ---------- panel frame */
.vc-panel.vc-cp{position:fixed;top:64px;right:16px;z-index:2147483000;width:452px;max-height:calc(100vh - 88px);overflow:hidden;--vc-cut:16px;--vc-stagger:60ms;
  background:linear-gradient(118deg,transparent 70%,rgba(255,70,85,.06) 70% 71.2%,transparent 71.2%),linear-gradient(180deg,#18242f,#0f1821 46%,#0c131b);
  box-shadow:inset 0 0 0 1px var(--vc-line-2),0 24px 60px rgba(0,0,0,.55);contain:layout paint}
.vc-cp[hidden]{display:none}
.vc-cp::after{content:"";position:absolute;left:0;top:16px;bottom:16px;width:3px;background:var(--vc-coral);pointer-events:none;transform-origin:top center}
.vc-cp-glow{position:absolute;right:-40px;top:-60px;width:260px;height:200px;pointer-events:none;background:radial-gradient(closest-side,rgba(255,70,85,.14),transparent);opacity:.9}
.vc-cp-head{flex:none;align-items:center;gap:12px;padding:18px 22px 14px 24px}
.vc-cp-head::after{left:24px;right:auto;width:96px;transform:none}
.vc-cp-head>.vc-idx{align-self:flex-end;margin-bottom:4px;font-size:14px}
.vc-cp-title{--vc-fs:40px;line-height:.8;color:var(--vc-paper)}
.vc-cp-health{margin-left:auto;display:inline-flex;align-items:center;gap:8px;font:600 11px/1 var(--vc-font-cond);letter-spacing:.26em;text-transform:uppercase;color:var(--vc-teal)}
.vc-cp-health[data-health=degraded]{color:var(--vc-amber)}.vc-cp-health[data-health=down]{color:var(--vc-coral)}
.vc-close{margin-right:-8px;font:400 22px/1 var(--vc-font)}
.vc-cp-body{position:relative;flex:1 1 auto;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:12px;padding:14px 22px 16px 24px}

/* ---------- kicker + last match */
.vc-cp-kick{display:grid;gap:6px}
.vc-cp-kick-row{display:flex;align-items:baseline;gap:12px}
.vc-cp-kick .vc-kicker{font-size:11px;white-space:nowrap}
.vc-cp-map{flex:1;min-width:0;font-size:22px;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vc-cp-new{align-self:center}
.vc-cp-status{margin:0;font:500 12px/1.3 var(--vc-font);color:var(--vc-paper-dim);text-align:right}

/* ---------- stats: big display numbers, meter or trend line, delta */
.vc-cp-stats{display:grid;grid-template-columns:1fr 1fr;gap:14px 22px;padding:14px 0 12px;box-shadow:inset 0 1px 0 var(--vc-line),inset 0 -1px 0 var(--vc-line)}
.vc-cp-stat{gap:7px}
.vc-cp-stat .vc-stat-num{--vc-fs:50px;white-space:nowrap}
.vc-cp-stat .vc-stat-num>small{font-size:.44em}
.vc-cp-stat[data-tone=down] .vc-stat-num{color:#fff}
.vc-cp-stat .vc-meter{height:4px;margin-top:2px}
.vc-cp-stat .vc-stat-delta{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--vc-paper-dim)}
.vc-cp-stat .vc-stat-delta.is-up{color:var(--vc-teal)}.vc-cp-stat .vc-stat-delta.is-down{color:var(--vc-coral)}
.vc-cp-trend{display:block;width:100%;height:22px;overflow:visible}
.vc-cp-trend-line{fill:none;stroke:var(--vc-paper);stroke-width:1.6;vector-effect:non-scaling-stroke}
.vc-cp-trend-area{fill:rgba(236,232,225,.06);stroke:none}
.vc-cp-trend-dot{fill:var(--vc-paper)}
.vc-cp-stat[data-tone=up] .vc-cp-trend-line{stroke:var(--vc-teal)}.vc-cp-stat[data-tone=up] .vc-cp-trend-dot{fill:var(--vc-teal)}.vc-cp-stat[data-tone=up] .vc-cp-trend-area{fill:rgba(61,213,176,.1)}
.vc-cp-stat[data-tone=down] .vc-cp-trend-line{stroke:var(--vc-coral)}.vc-cp-stat[data-tone=down] .vc-cp-trend-dot{fill:var(--vc-coral)}.vc-cp-stat[data-tone=down] .vc-cp-trend-area{fill:rgba(255,70,85,.1)}

/* ---------- section heads: spaced caps + ruler */
.vc-cp-sub{display:flex;align-items:center;gap:12px;margin-top:2px}
.vc-cp-sub .vc-label{margin:0;font-size:10px;letter-spacing:.3em;white-space:nowrap;color:var(--vc-paper)}
.vc-cp-sub .vc-ruler{flex:1;height:8px;color:var(--vc-line-2)}

/* ---------- top weaknesses: numbered rows, severity chip */
.vc-cp-list{margin:0;padding:0;list-style:none;display:grid;gap:5px}
.vc-cp-row-btn{position:relative;display:grid;grid-template-columns:30px 1fr auto;align-items:center;gap:12px;width:100%;min-height:46px;padding:6px 12px 6px 10px;border:0;cursor:pointer;text-align:left;font:inherit;color:inherit;
  background:linear-gradient(90deg,rgba(236,232,225,.05),rgba(236,232,225,.02));box-shadow:inset 0 0 0 1px var(--vc-line);clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%);
  transition:background-color var(--vc-t-fast) linear,translate var(--vc-t) var(--vc-ease)}
.vc-cp-row-btn::before{content:"";position:absolute;left:0;top:0;bottom:0;width:2px;background:var(--vc-coral);transform:scaleY(0);transform-origin:bottom;transition:transform var(--vc-t) var(--vc-ease)}
.vc-cp-row-btn:hover{background:rgba(236,232,225,.08);translate:4px 0}
.vc-cp-row-btn:hover::before,.vc-cp-row-btn:focus-visible::before{transform:none}
.vc-cp-row-btn:focus-visible{outline:none;box-shadow:inset 0 0 0 1px var(--vc-gold)}
.vc-cp-row-n{font:900 34px/.8 var(--vc-display);color:var(--vc-coral);text-align:center}
.vc-cp-row-text{min-width:0}
.vc-cp-row-text strong{display:block;font:600 15px/1.1 var(--vc-font-cond);letter-spacing:.02em;color:var(--vc-paper)}
.vc-cp-row-text small{display:block;margin-top:3px;font:500 12px/1.2 var(--vc-font);color:var(--vc-paper-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vc-cp-sev{height:18px;padding:0 9px;font-size:9px;letter-spacing:.2em}

/* ---------- clips: chevron slot cards */
.vc-cp-clips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;padding:4px 0 2px}
.vc-cp-clips[data-n="1"]{grid-template-columns:minmax(0,.5fr)}
.vc-cp-clips[data-n="2"]{grid-template-columns:repeat(2,minmax(0,.75fr))}
.vc-clip{--vc-chev:22px;--vc-chev-in:18px;display:flex;flex-direction:column;gap:6px;min-height:0;padding:10px 10px calc(var(--vc-chev) + 12px);cursor:default}
.vc-clip.is-on{scale:1}
.vc-clip-meta{display:flex;align-items:baseline;gap:8px}
.vc-clip-num{font:900 22px/.8 var(--vc-display);color:var(--vc-coral)}
.vc-clip-meta .vc-label{font-size:9px;letter-spacing:.18em;white-space:nowrap}
.vc-clip-name{display:block;min-height:2em;font:900 21px/.92 var(--vc-display);text-transform:uppercase;color:var(--vc-paper)}
.vc-clip-sub{display:flex;align-items:center;justify-content:space-between;gap:6px}
.vc-clip-val{font:900 20px/1 var(--vc-display);color:var(--vc-paper-dim)}
.vc-clip-out{height:16px;padding:0 7px;font-size:8px;letter-spacing:.16em}
.vc-clip[data-outcome=lost] .vc-clip-out{color:#fff;background:var(--vc-coral)}
.vc-clip[data-outcome=won] .vc-clip-out{color:var(--vc-navy);background:var(--vc-teal)}
.vc-clip[data-outcome=traded] .vc-clip-out{color:var(--vc-navy);background:var(--vc-gold)}
.vc-clip-what{font:600 9px/1.2 var(--vc-font-cond);letter-spacing:.16em;text-transform:uppercase;color:var(--vc-paper-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vc-clip-line{margin:0;font:500 11px/1.35 var(--vc-font);color:var(--vc-paper-dim);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vc-clip .vc-row{display:grid;gap:5px;margin-top:auto;padding-top:4px}
.vc-clip .vc-btn{min-height:28px;padding:0 8px;font-size:10px;letter-spacing:.14em}
.vc-clip .vc-btn-primary .vc-chev{width:5px;height:8px}

/* ---------- carry-over */
.vc-carry{display:grid;gap:8px;padding:12px 14px;box-shadow:inset 2px 0 0 var(--vc-paper-faint),inset 0 0 0 1px var(--vc-line)}
.vc-carry[data-trend=better]{box-shadow:inset 2px 0 0 var(--vc-teal),inset 0 0 0 1px var(--vc-line)}
.vc-carry[data-trend=worse]{box-shadow:inset 2px 0 0 var(--vc-coral),inset 0 0 0 1px var(--vc-line)}
.vc-carry-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.vc-carry-head .vc-label{font-size:10px;color:var(--vc-paper)}
.vc-carry-line{margin:0;font:500 12px/1.35 var(--vc-font);color:var(--vc-paper-dim)}
.vc-carry svg{display:block;width:100%;height:44px}
.vc-cp .vc-bar{fill:rgba(236,232,225,.22)}
.vc-cp .vc-recent{fill:rgba(236,232,225,.035)}
.vc-cp polyline.vc-trend{fill:none;stroke:var(--vc-paper);stroke-width:1.5;vector-effect:non-scaling-stroke}.vc-cp circle.vc-trend{fill:var(--vc-paper)}
.vc-carry[data-trend=better] polyline.vc-trend{stroke:var(--vc-teal)}.vc-carry[data-trend=better] circle.vc-trend{fill:var(--vc-teal)}
.vc-carry[data-trend=worse] polyline.vc-trend{stroke:var(--vc-coral)}.vc-carry[data-trend=worse] circle.vc-trend{fill:var(--vc-coral)}

/* ---------- TRAIN call to action */
.vc-cp-train{position:relative;flex:none;display:grid;justify-items:center;gap:8px;padding:12px 22px 12px 24px;box-shadow:inset 0 1px 0 var(--vc-line)}
.vc-cp-train::before{content:"";position:absolute;left:24px;right:22px;top:-24px;height:24px;pointer-events:none;background:linear-gradient(180deg,transparent,rgba(12,19,27,.9))}
.vc-cp-cta{align-self:stretch;width:calc(100% - 10px);min-height:54px;font-size:30px;letter-spacing:.03em}
.vc-cp-cta-sub{font-size:9px;letter-spacing:.3em;color:var(--vc-paper-faint)}

/* ---------- update strip */
.vc-foot{position:relative;flex:none;display:flex;align-items:center;gap:10px;min-height:46px;padding:8px 22px 8px 24px;background:#0a1017;box-shadow:inset 0 1px 0 var(--vc-line)}
.vc-foot-mark{flex:none;width:6px;height:6px;transform:rotate(45deg);background:var(--vc-teal)}
.vc-foot[data-update=pending] .vc-foot-mark{background:var(--vc-coral)}
.vc-foot-text{flex:1;font:600 10px/1.3 var(--vc-font-cond);letter-spacing:.16em;text-transform:uppercase;color:var(--vc-paper-faint)}
.vc-foot[data-update=pending] .vc-foot-text{color:var(--vc-paper)}
.vc-foot .vc-btn{min-height:28px;padding:0 12px;font-size:10px}


/* ---------- intro choreography (cues from panel-view CUES; parts relative to their element's --vc-at) */
.vc-cp[data-intro].vc-in::after{${PART("vc-wipe-down", 520, 180, "var(--vc-ease-snap)")}}
.vc-cp[data-intro].vc-in .vc-cp-glow{${PART("vc-fade", 700, 200, "linear")}}
.vc-cp-head.vc-in>.vc-idx{${PART("vc-blink", 360, 0, "steps(1,end)")}}
.vc-cp-head.vc-in .vc-cp-title{${PART("vc-wipe", 460, 40, "var(--vc-ease-snap)")}}
.vc-cp-head.vc-in .vc-cp-health{${PART("vc-from-right", 420, 160)}}
.vc-cp-head.vc-in::after{${PART("vc-grow-x", 520, 120, "var(--vc-ease-snap)")}}
.vc-cp-kick.vc-in{${PART("vc-fade", 240, 0, "linear")}}
.vc-cp-kick.vc-in .vc-cp-map{${PART("vc-wipe", 460, 60, "var(--vc-ease-snap)")}}
.vc-cp-kick.vc-in .vc-cp-status{${PART("vc-fade", 300, 240, "linear")}}
.vc-cp-stat.vc-in{${PART("vc-rise", 460, 0)}}
.vc-cp-stat.vc-in .vc-cp-trend-line{stroke-dasharray:1;${PART("vc-cp-line", 760, 160, "var(--vc-ease-snap)")}}
.vc-cp-stat.vc-in .vc-cp-trend-area{${PART("vc-fade", 400, 520, "linear")}}
.vc-cp-stat.vc-in .vc-cp-trend-dot{transform-box:fill-box;transform-origin:center;${PART("vc-pop", 320, 820)}}
.vc-cp-stat.vc-in .vc-stat-delta{${PART("vc-from-left", 360, 300)}}
.vc-cp-sub.vc-in .vc-label{${PART("vc-from-left", 360, 0)}}
.vc-cp-sub.vc-in .vc-ruler{transform-origin:left center;${PART("vc-grow-x", 640, 80, "var(--vc-ease-snap)")}}
.vc-cp-row.vc-in{${PART("vc-from-right", 420, 0)}}
.vc-cp-row.vc-in .vc-cp-row-n{${PART("vc-drop", 380, 140, "var(--vc-ease-drop)")}}
.vc-cp-row.vc-in .vc-cp-sev{${PART("vc-flash", 420, 260)}}
.vc-clip.vc-in .vc-clip-num{${PART("vc-blink", 360, 300, "steps(1,end)")}}
.vc-clip.vc-in .vc-clip-name{${PART("vc-wipe", 420, 340, "var(--vc-ease-snap)")}}
.vc-clip.vc-in .vc-row{${PART("vc-fade", 300, 480, "linear")}}
.vc-carry.vc-in svg{${PART("vc-wipe", 620, 200, "var(--vc-ease-snap)")}}
.vc-foot.vc-in{${PART("vc-fade", 300, 0, "linear")}}
.vc-foot.vc-in .vc-foot-mark{${PART("vc-pop", 320, 120)}}
.vc-cp-cta-sub.vc-in{${PART("vc-fade", 300, 0, "linear")}}
@keyframes vc-cp-line{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}

/* re-renders after the intro, a hidden panel and the motion levels: no motion */
.vc-cp:not([data-intro]),.vc-cp:not([data-intro]) :is(.vc-in,.vc-in>*,.vc-in .vc-p-frame,${OWN}),.vc-cp:not([data-intro]) .vc-in::before,.vc-cp:not([data-intro]) .vc-in::after,.vc-cp:not([data-intro])::after{animation:none!important}
html[data-vc-motion=reduced] .vc-cp :is(${OWN}),html[data-vc-motion=reduced] .vc-cp::after{animation-name:vc-fade!important;animation-duration:var(--vc-t-fast)!important;animation-delay:0ms!important}
html[data-vc-motion=off] .vc-cp :is(${OWN}),html[data-vc-motion=off] .vc-cp::after,html[data-vc-motion=off] .vc-cp{animation:none!important}
@media (prefers-reduced-motion:reduce){.vc-cp :is(${OWN}),.vc-cp::after,.vc-cp{animation:none!important}}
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
