// Collection screen (weapon tabs, skin grid, skin detail, variants, equip, buddies). Owner: skin-collection worker.
//
// openVaim draws Collection as `section.es-col` (fixed under the top bar) with four blocks: head, stage (hero render),
// info (name, variant label, swatches, equip/download/delete) and strip (weapon tabs + a horizontal tile row). The
// Buddies view reuses the same four blocks (stage = 3D canvas, info = goal box, strip = tabs + gun chips + tile row).
// The leaderboards page reuses `.es-col` too (`.es-col.es-lb`), so every rule here skips it.
//
// Layout (CSS only, like VALORANT's skin detail): head, info and strip become `display:contents`, so their children
// sit straight on one grid: left pane = breadcrumb + a 3-wide scrolling tile grid; right = weapon tabs on top, the
// skin title with a tier diamond, the hero render center stage on a lit navy backdrop, variants bottom-left, the
// chamfered EQUIP bottom-right. Nothing is hidden and nothing changes behaviour: the row still scrolls (vertically
// now; openVaim's sideways drag/wheel code bails out when there is no horizontal overflow, and its arrows only show
// with horizontal overflow).
//
// Motion: openVaim re-renders the whole page (innerHTML) on every click, while the <section> itself lives as long as
// Collection is open. So the section runs a stepped custom-property animation (--vc-col-fresh: 1 for the first
// FRESH_MS, then 0) and the "open" choreography (breadcrumb, tabs, tile cascade, backdrop) sits in
// `@container style(--vc-col-fresh: 1)`: it plays once per open, and later re-renders show those parts at rest
// (an animated custom property can't feed animation-* values, a style query can gate them). The per-skin parts (hero
// slide, title wipe, backdrop ring, swatch pop, equip wipe, selected-tile snap) play on every pick, like VALORANT.
// Only transform-family properties (translate/scale, which compose with hover `transform`), opacity and clip-path
// animate. Full motion only on the lobby page (never inside the in-round pause dialog); reduced = short fades;
// off and prefers-reduced-motion = none.
import { S } from "./base.js";

/** How long Collection counts as "just opened" (covers the longest open delay + duration below). */
export const FRESH_MS = 1400;

/** The page itself, never the leaderboards page that borrows its class. */
const COL = ".es-col:not(.es-lb)";
/** Full motion, lobby Collection only (the pause-dialog copy sits inside <dialog>, not straight under body). */
const M = `html[data-vc-skin][data-vc-motion=full]:not(#vc):not(#es) body:not(.al-training-active) > ${COL}`;
const MR = `html[data-vc-skin][data-vc-motion=reduced]:not(#vc):not(#es) body:not(.al-training-active) > ${COL}`;
/** English UI (the category labels are CSS text, so other languages don't get them). */
const EN = `html[data-vc-skin][data-aim-local]:not([data-aim-lang]:not([data-aim-lang^=en])):not(#vc):not(#es) body ${COL}`;

const E = "var(--vc-ease)";
const SNAP = "var(--vc-ease-snap)";
/** Per-pick animation: plays on every render. */
const a = (name: string, ms: number, delay: number | string, ease = E) =>
  `animation:${name} ${ms}ms ${ease} ${typeof delay === "number" ? `${delay}ms` : delay} both`;
/** Tile cascade: diagonal (row + column), rows capped. */
const TILE_DELAY = "calc(240ms + (min(var(--vc-cr,0),8) + var(--vc-cc,0)) * 45ms)";

const CHAMFER = "polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)";
const DIAMOND = "polygon(50% 0,100% 50%,50% 100%,0 50%)";
/** openVaim's base site forces `letter-spacing:normal`, button `text-transform:none`/`font-weight:600` (all !important). */
const SPACED = (px: number | string, em: number) => `font-size:${typeof px === "number" ? `${px}px` : px};font-weight:600!important;letter-spacing:${em}em!important;text-transform:uppercase!important`;
/** Four L-shaped corner brackets drawn with gradients on one pseudo-element (no extra DOM). */
const brackets = (c: string, len = 12, w = 2) => {
  const g = `linear-gradient(${c},${c})`;
  return `background:${[
    `${g} 0 0/${len}px ${w}px`, `${g} 0 0/${w}px ${len}px`,
    `${g} 100% 0/${len}px ${w}px`, `${g} 100% 0/${w}px ${len}px`,
    `${g} 0 100%/${len}px ${w}px`, `${g} 0 100%/${w}px ${len}px`,
    `${g} 100% 100%/${len}px ${w}px`, `${g} 100% 100%/${w}px ${len}px`,
  ].join(",")};background-repeat:no-repeat`;
};
/** Diagonal cascade index for the 3-wide tile grid: row (capped) + column. */
const CASCADE = [
  ":nth-child(3n+2){--vc-cc:1}", ":nth-child(3n+3){--vc-cc:2}",
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((r) => `:nth-child(n+${r * 3 + 1}){--vc-cr:${r}}`),
].map((r) => `&${r}`).join("");
/** Sibling index for short rows (tabs, swatches, chips), capped at 9. */
const IDX = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => `&:nth-child(${n}){--vc-k:${n - 1}}`).join("") + "&:nth-child(n+10){--vc-k:9}";
/** Weapon tab → category heading (English only, see EN). */
const CATEGORY: Record<string, string> = { ghost: "Sidearms", vandal: "Rifles", operator: "Sniper", melee: "Melee" };

export const COLLECTION_CSS = `
@property --vc-col-fresh{syntax:"<number>";inherits:true;initial-value:0}

${S} ${COL}{
--cs:clamp(300px,27vw,640px);--cx:clamp(20px,2.2vw,48px);--ca:clamp(220px,16vw,340px);
display:grid;grid-template-columns:var(--cs) minmax(0,1fr) var(--ca);
grid-template-rows:auto auto minmax(0,1fr) auto auto clamp(18px,3.2vh,44px);
background:linear-gradient(90deg,#0b141c 0,#0d1721 calc(var(--cs) - 1px),rgba(236,232,225,.1) calc(var(--cs) - 1px),rgba(236,232,225,.1) var(--cs),transparent var(--cs)),var(--vc-navy);
color:var(--vc-paper);font-family:var(--vc-font);
> *,.es-col-info > *,.es-col-strip > *{position:relative;z-index:1}

/* ---------- left pane: breadcrumb ---------- */
.es-col-head{grid-column:1;grid-row:1;align-self:end;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:20px var(--cx) 14px;min-width:0}
.es-col-kicker{${SPACED("clamp(12px,.62vw,16px)", .2)};color:var(--vc-paper-dim);gap:10px}
.es-col-kicker::before{width:3px;height:13px;background:var(--vc-coral);transform:skewX(-16deg)}
.es-col-head h1{margin:0;${SPACED("clamp(13px,.68vw,17px)", .16)};color:var(--vc-paper);display:flex;align-items:baseline;gap:10px;line-height:1}
.es-col-head h1::before{content:"";align-self:center;width:1px;height:13px;background:var(--vc-line-2)}
.es-col-head p{flex-basis:100%;margin:2px 0 0;font-size:clamp(12px,.55vw,14px);letter-spacing:.03em!important;color:var(--vc-paper-faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* ---------- top: weapon tabs as category tabs ---------- */
.es-col-strip,.es-col-info{display:contents}
.es-col-strip > .es-col-tabs:not(.es-buddy-guns){grid-column:2 / 4;grid-row:1;align-self:end;display:flex;flex-wrap:nowrap;gap:2px;margin:0;padding:26px var(--cx) 0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;
 box-shadow:inset 0 -1px 0 var(--vc-line);
 button{position:relative;flex:none;padding:12px 14px 13px;background:transparent;color:var(--vc-paper-dim);${SPACED("clamp(13px,.7vw,18px)", .1)};
  transition:color var(--vc-t-fast) linear,background-color var(--vc-t) ${E}}
 button::after{content:"";position:absolute;left:10px;right:10px;bottom:0;height:2px;background:var(--vc-coral);transform:scaleX(0);opacity:0;transition:transform var(--vc-t) ${E},opacity var(--vc-t) ${E}}
 button:hover{color:var(--vc-paper);background:linear-gradient(0deg,rgba(236,232,225,.06),transparent 80%)}
 button:hover::after{transform:scaleX(.3);opacity:.55}
 button.is-on{background:linear-gradient(0deg,rgba(255,70,85,.12),transparent 85%);color:#fff}
 button.is-on::after{transform:none;opacity:1}
 button:is([data-weapon=vandal],[data-weapon=operator],[data-weapon=melee]){margin-left:14px}
 .es-col-buddies-tab{margin-left:22px}
 .es-col-buddies-tab::before{content:"";position:absolute;left:-12px;top:10px;bottom:10px;width:1px;background:var(--vc-line-2)}
}

/* ---------- left pane: skin grid ---------- */
.es-col-rail{grid-column:1;grid-row:2 / 7;min-height:0;display:flex;flex-direction:column}
.es-col-rail::before{display:none}
.es-col-rail::after{top:auto;left:0;right:0;bottom:0;width:auto;height:56px;opacity:1;background:linear-gradient(0deg,#0c151e,rgba(12,21,30,0))}
.es-col-arrow{display:none}
.es-col-strip > .es-col-row,.es-col-rail > .es-col-row{grid-column:1;grid-row:3 / 7;min-height:0;
 display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:max-content;align-content:start;gap:8px;
 overflow-x:hidden;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(236,232,225,.22) transparent;
 padding:6px calc(var(--cx) - 6px) 48px var(--cx);cursor:default;user-select:none}
.es-col-rail > .es-col-row{flex:1}

.es-col-tile{width:auto;height:auto;aspect-ratio:1 / .9;overflow:hidden;padding:0;
 background:linear-gradient(155deg,#1d2c3a,#121d28 70%);box-shadow:inset 0 0 0 1px rgba(236,232,225,.1);color:var(--vc-paper-dim);
 transition:transform var(--vc-t) ${E},background-color var(--vc-t-fast) linear,box-shadow var(--vc-t-fast) linear,color var(--vc-t-fast) linear;
 ${CASCADE}
 img{left:0;right:0;top:7%;width:100%;height:68%;object-fit:cover;object-position:44% 52%;transition:transform var(--vc-t-slow) ${E};transform-origin:50% 55%}
 span{left:0;right:0;bottom:0;padding:16px 8px 0;border-bottom:7px solid rgba(12,20,28,.92);font-size:clamp(11px,.52vw,14px);font-weight:600;letter-spacing:.03em!important;line-height:1.15;color:inherit;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;background:linear-gradient(0deg,rgba(12,20,28,.92) 40%,rgba(12,20,28,0))}
 i{left:7px;top:7px;padding:3px 5px 2px;font-size:9px;letter-spacing:.14em!important;color:var(--vc-paper);background:rgba(10,18,25,.78);box-shadow:inset 0 0 0 1px var(--vc-line)}
 &::before{content:"";position:absolute;inset:4px;z-index:2;pointer-events:none;${brackets("var(--vc-gold)", 11, 1.5)};opacity:0;transform:scale(1.08);
  transition:opacity var(--vc-t-fast) linear,transform var(--vc-t) ${E}}
 &:hover{transform:translateY(-3px)!important;color:var(--vc-paper);background:linear-gradient(155deg,#25384a,#16232f 70%);box-shadow:inset 0 0 0 1px rgba(200,170,110,.4),0 10px 18px -10px rgba(0,0,0,.8)}
 &:hover img{transform:scale(1.07)}
 &:hover::before{opacity:1;transform:none}
 &:active{transform:translateY(-1px) scale(.98)!important}
 &.is-on{color:#fff;background:linear-gradient(155deg,rgba(61,213,176,.24),rgba(61,213,176,.05) 60%,#121d28);box-shadow:inset 0 0 0 2px var(--vc-teal),inset 0 0 22px rgba(61,213,176,.16)}
 &.is-on::before{${brackets("#fff", 9, 2)};inset:-1px;opacity:1;transform:none}
 &.is-eq::after{content:"\\2605";right:7px;top:5px;font-size:13px;line-height:1;letter-spacing:0!important;color:var(--vc-gold);text-shadow:0 1px 2px rgba(0,0,0,.8)!important}
 &.es-buddy-tile img{object-fit:contain;left:18%;right:auto;top:10%;width:64%;height:62%}
 &.es-buddy-tile .es-buddy-lock{top:6px;right:6px;left:auto;${SPACED(9, .12)};font-style:normal;background:rgba(10,18,25,.85);border:0;box-shadow:inset 0 0 0 1px var(--vc-line-2);color:var(--vc-paper-dim)}
 &.is-locked:hover{transform:none!important}
 &.is-locked::before{display:none}
 i.es-skin-badge{color:var(--vc-teal);background:rgba(10,18,25,.86)}
}
.es-buddy-guns{grid-column:1;grid-row:2;display:flex;flex-wrap:wrap;gap:4px;margin:0;padding:4px var(--cx) 10px;
 button{padding:6px 10px;background:rgba(236,232,225,.04);box-shadow:inset 0 0 0 1px var(--vc-line);color:var(--vc-paper-dim);${SPACED(11, .1)};clip-path:var(--vc-chamfer-sm)!important;
  transition:background-color var(--vc-t-fast) linear,color var(--vc-t-fast) linear}
 button:hover{color:var(--vc-paper);background:rgba(236,232,225,.09)}
 button.is-on{background:var(--vc-paper);color:var(--vc-navy);box-shadow:none}
}

/* ---------- stage: lit navy backdrop, hero render ---------- */
.es-col-stage{grid-column:2 / 4;grid-row:1 / 7;z-index:0;overflow:hidden;padding:clamp(120px,17vh,190px) 5% clamp(120px,17vh,180px) 4%;
 background:
  linear-gradient(118deg,transparent 0 31%,rgba(236,232,225,.035) 31% 31.15%,transparent 31.15% 64%,rgba(236,232,225,.03) 64% 64.1%,transparent 64.1%),
  radial-gradient(ellipse 52% 46% at 55% 50%,rgba(70,110,150,.28),transparent 70%),
  radial-gradient(ellipse 90% 70% at 60% 40%,#1a2b3c,#121f2b 55%,#0c151d);
 &::before{content:"";position:absolute;left:54%;top:50%;width:min(58vh,36vw);aspect-ratio:1;margin:calc(min(58vh,36vw) / -2) 0 0 calc(min(58vh,36vw) / -2);
  transform:rotate(45deg);box-shadow:inset 0 0 0 1px rgba(236,232,225,.045),0 0 0 calc(min(58vh,36vw) * .09) rgba(236,232,225,.008),0 0 0 calc(min(58vh,36vw) * .092) rgba(200,170,110,.09);pointer-events:none}
 &::after{content:"";position:absolute;left:18%;right:12%;bottom:15%;height:14%;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,.45),transparent 70%);pointer-events:none}
}
.es-col-hero{position:relative;z-index:1;width:min(100%,58vw,1100px);height:auto;filter:drop-shadow(0 26px 30px rgba(0,0,0,.55))}
.es-buddy-canvas{position:relative;z-index:1}
/* sidearms and knives sit smaller on stage, like the game's own detail view */
&:has(.es-col-row:is([data-weapon=ghost],[data-weapon=sheriff],[data-weapon=melee])) .es-col-hero{width:min(100%,38vw,760px)}

/* ---------- title (skin name) with a tier diamond ---------- */
.es-col-info > b{grid-column:2;grid-row:2;align-self:start;display:flex;align-items:center;gap:.36em;margin:clamp(14px,2.6vh,30px) var(--cx) 0;min-width:0;
 font-size:clamp(26px,2.4vw,64px);font-weight:700!important;line-height:1;letter-spacing:.015em!important;font-stretch:condensed;text-transform:uppercase;color:var(--vc-paper);text-shadow:0 2px 14px rgba(0,0,0,.45)!important}
.es-col-info > b::before{content:"";flex:none;width:.6em;height:.6em;background:linear-gradient(135deg,var(--vc-coral) 20%,var(--vc-violet));clip-path:${DIAMOND};box-shadow:none}
.es-col-info > b::after{content:"";position:absolute;left:0;bottom:-12px;width:min(160px,40%);height:1px;background:linear-gradient(90deg,var(--vc-gold),transparent)}

/* ---------- variants (bottom left) ---------- */
.es-col-info > small{grid-column:2;grid-row:4;align-self:end;display:flex;align-items:center;gap:10px;margin:0 var(--cx) 10px;${SPACED("clamp(12px,.6vw,16px)", .18)};color:var(--vc-paper-dim)}
.es-col-info > small::before{content:"";width:18px;height:1px;background:var(--vc-gold)}
.es-col-swatches{grid-column:2;grid-row:5;align-self:center;justify-self:start;justify-content:flex-start;gap:8px;margin:0 var(--cx);
 button{position:relative;width:clamp(36px,2.1vw,54px);height:clamp(36px,2.1vw,54px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2),inset 0 -10px 14px rgba(0,0,0,.28);outline:0;
  transition:transform var(--vc-t) ${E},box-shadow var(--vc-t-fast) linear;${IDX}}
 button:hover{transform:translateY(-3px)!important}
 button.is-on{outline:2px solid var(--vc-teal);outline-offset:3px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)}
 button.is-on::after{content:"";position:absolute;right:-6px;bottom:-6px;width:10px;height:10px;background:var(--vc-teal);clip-path:${DIAMOND}}
 .es-col-variant-text{min-width:64px;width:auto;height:clamp(36px,2.1vw,54px);padding:0 14px;background:rgba(236,232,225,.05);color:var(--vc-paper-dim);${SPACED(12, .12)};clip-path:var(--vc-chamfer-sm)!important;box-shadow:inset 0 0 0 1px var(--vc-line-2)}
 .es-col-variant-text:hover{color:var(--vc-paper)}
 .es-col-variant-text.is-on{outline:0;color:var(--vc-navy);background:var(--vc-teal);box-shadow:none}
 .es-col-variant-text.is-on::after{display:none}
}

/* ---------- actions (bottom right) ---------- */
.es-col-info > :is(.es-col-equip,.es-skin-download){grid-column:3;grid-row:5;align-self:center;justify-self:end;position:relative;overflow:hidden;width:calc(var(--ca) - var(--cx));height:clamp(46px,3.6vh,62px);margin:0 var(--cx) 0 0;
 display:flex;align-items:center;justify-content:center;gap:10px;clip-path:${CHAMFER}!important;background:var(--vc-paper);color:var(--vc-navy);${SPACED("clamp(15px,.8vw,20px)", .18)};font-weight:700!important;
 box-shadow:inset 0 0 0 1px #fff,inset 0 0 0 3px var(--vc-paper),inset 0 0 0 4px rgba(15,25,35,.35);
 transition:background-color var(--vc-t-fast) linear,color var(--vc-t-fast) linear,transform var(--vc-t-fast) ${E}}
.es-col-info > :is(.es-col-equip,.es-skin-download)::after{content:"";position:absolute;top:0;bottom:0;left:0;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-130%) skewX(-18deg);transition:transform 0s;pointer-events:none}
.es-col-info > :is(.es-col-equip,.es-skin-download):hover:not(:disabled){background:#fff;color:var(--vc-navy)}
.es-col-info > :is(.es-col-equip,.es-skin-download):hover:not(:disabled)::after{transform:translateX(330%) skewX(-18deg);transition:transform .65s ${E}}
.es-col-info > :is(.es-col-equip,.es-skin-download):active:not(:disabled){transform:scale(.97)!important}
.es-col-info > .es-col-equip.is-equipped{background:rgba(61,213,176,.1);color:var(--vc-teal);box-shadow:inset 0 0 0 1px rgba(61,213,176,.55)}
.es-col-info > .es-col-equip.is-equipped::before{content:"\\2605";font-size:16px;letter-spacing:0!important;color:var(--vc-gold)}
.es-col-info > .es-skin-download{background:var(--vc-coral);color:#fff;box-shadow:inset 0 -3px 0 rgba(0,0,0,.16)}
.es-col-info > .es-skin-download:hover:not(:disabled){background:#ff5f6c;color:#fff}
.es-col-info > .es-buddy-all{width:auto;min-width:calc(var(--ca) - var(--cx));padding:0 22px;${SPACED(13, .12)};font-weight:700!important}
.es-col-info > .es-skin-delete{grid-column:3;grid-row:4;align-self:end;justify-self:end;width:calc(var(--ca) - var(--cx));min-height:34px;margin:0 var(--cx) 8px 0;
 background:transparent;border:0;box-shadow:inset 0 0 0 1px var(--vc-line-2);color:var(--vc-paper-dim);${SPACED(11, .14)};clip-path:var(--vc-chamfer-sm)!important;
 transition:background-color var(--vc-t-fast) linear,color var(--vc-t-fast) linear,box-shadow var(--vc-t-fast) linear}
.es-col-info > .es-skin-delete:hover:not(:disabled){color:var(--vc-coral);box-shadow:inset 0 0 0 1px var(--vc-coral)}
.es-col-info > .es-skin-delete.is-armed{background:var(--vc-coral);color:#fff;box-shadow:none}
.es-buddy-goal{grid-column:3;grid-row:3;align-self:end;justify-self:end;width:calc(var(--ca) - var(--cx));box-sizing:border-box;margin:0 var(--cx) 14px 0;padding:14px 16px;
 background:rgba(15,25,35,.9);border:0;box-shadow:inset 0 0 0 1px var(--vc-line),inset 0 2px 0 var(--vc-coral);
 b{${SPACED(12, .18)};color:var(--vc-paper)}
 span{font-size:12.5px;color:var(--vc-paper-dim)}
 em{color:var(--vc-gold);font-size:12px}
}
.es-skin-status{grid-column:3;grid-row:2;align-self:start;justify-self:end;max-width:calc(var(--ca) - var(--cx));margin:clamp(14px,2.6vh,30px) var(--cx) 0 0;padding:0;
 ${SPACED(11, .12)};line-height:1.5;color:var(--vc-paper-dim)}
.es-skin-transfer progress{accent-color:var(--vc-teal)}
.es-skin-status button{background:transparent;border:0;box-shadow:inset 0 0 0 1px var(--vc-line-2);color:var(--vc-paper);clip-path:var(--vc-chamfer-sm)!important;${SPACED(11, .12)}}
.es-skin-status button:hover{color:var(--vc-coral);box-shadow:inset 0 0 0 1px var(--vc-coral)}
.es-round-back{position:absolute;z-index:3;background:var(--vc-navy-2);border:0;box-shadow:inset 0 0 0 1px var(--vc-line-2);clip-path:var(--vc-chamfer-sm)!important;${SPACED(13, .12)}}
.es-round-back:hover{background:var(--vc-navy-3);box-shadow:inset 0 0 0 1px var(--vc-coral)}

@media (max-height:760px){
 .es-col-head{padding-top:12px;padding-bottom:10px}
 .es-col-strip > .es-col-tabs:not(.es-buddy-guns){padding-top:22px}
 .es-col-strip > .es-col-tabs:not(.es-buddy-guns) button{padding-block:10px 11px}
 .es-col-info > b{font-size:clamp(24px,2.2vw,40px)}
 .es-col-info > :is(.es-col-equip,.es-skin-download){height:42px}
 .es-col-swatches button{width:32px;height:32px}
 .es-col-swatches .es-col-variant-text{height:32px}
}
}

${EN}{
.es-col-strip > .es-col-tabs:not(.es-buddy-guns){padding-top:30px}
${Object.entries(CATEGORY).map(([id, label]) => `.es-col-strip > .es-col-tabs:not(.es-buddy-guns) [data-weapon=${id}]::before{content:"${label}"}`).join("\n")}
.es-col-strip > .es-col-tabs:not(.es-buddy-guns) :is(${Object.keys(CATEGORY).map((k) => `[data-weapon=${k}]`).join(",")})::before{position:absolute;left:14px;top:-16px;${SPACED(10, .22)};font-weight:700!important;color:var(--vc-gold);white-space:nowrap;pointer-events:none}
}

/* ---------- motion: full ---------- */
${M}{
${a("vc-col-fresh", FRESH_MS, 0, "steps(1,end)")},vc-col-fade 260ms linear both;
/* every pick */
.es-col-tile.is-on{${a("vc-col-snap", 300, 0, SNAP)}}
.es-col-tile.is-on::before{${a("vc-col-bracket", 320, 40, SNAP)}}
.es-col-stage::before{${a("vc-col-ring", 900, 60)}}
.es-col-stage::after{${a("vc-col-fade", 700, 200, "linear")}}
.es-col-hero,.es-buddy-canvas{${a("vc-col-hero", 720, 80)}}
.es-col-info > b{${a("vc-col-wipe", 560, 140, SNAP)}}
.es-col-info > b::after{transform-origin:left;${a("vc-col-grow", 600, 420)}}
.es-col-info > small{${a("vc-col-rise", 420, 260)}}
.es-col-swatches button{${a("vc-col-pop", 380, "calc(320ms + var(--vc-k,0) * 55ms)", SNAP)}}
.es-col-info > :is(.es-col-equip,.es-skin-download){transform-origin:right center;${a("vc-col-bar", 460, 300, SNAP)}}
.es-col-info > .es-skin-delete,.es-buddy-goal,.es-skin-status{${a("vc-col-rise", 420, 380)}}
/* only while just opened: a style query on the stepped property (an animated custom property can't feed animation-* values directly) */
@container style(--vc-col-fresh: 1){
 .es-col-head{${a("vc-col-left", 520, 120)}}
 .es-col-strip > .es-col-tabs:not(.es-buddy-guns) button{${a("vc-col-drop", 420, "calc(160ms + var(--vc-k,0) * 40ms)")};${IDX}}
 .es-col-strip > .es-col-tabs:not(.es-buddy-guns) button::before{${a("vc-col-fade", 400, "calc(420ms + var(--vc-k,0) * 40ms)", "linear")}}
 .es-buddy-guns button{${a("vc-col-drop", 360, "calc(200ms + var(--vc-k,0) * 30ms)")};${IDX}}
 .es-col-tile{${a("vc-col-tile", 460, TILE_DELAY)}}
 .es-col-tile.is-on{animation:vc-col-tile 460ms ${E} ${TILE_DELAY} both,vc-col-snap 300ms ${SNAP} calc(${TILE_DELAY} + 380ms) both}
 .es-col-rail::after{${a("vc-col-fade", 600, 500, "linear")}}
 .es-col-stage{${a("vc-col-fade", 420, 0, "linear")}}
}
}
/* reduced: one short fade per pick, nothing moves */
${MR}{animation:vc-col-fade 180ms linear both;
 :is(.es-col-hero,.es-buddy-canvas,.es-col-info > b){animation:vc-col-fade 180ms linear both}
}
html[data-vc-skin][data-vc-motion=off] ${COL} *{transition:none!important}
@media (prefers-reduced-motion:reduce){
 html[data-vc-skin] ${COL},html[data-vc-skin] ${COL} *,html[data-vc-skin] ${COL} ::before,html[data-vc-skin] ${COL} ::after{animation:none!important;transition:none!important}
}

@keyframes vc-col-fresh{from{--vc-col-fresh:1}to{--vc-col-fresh:0}}
@keyframes vc-col-fade{from{opacity:0}to{opacity:1}}
@keyframes vc-col-left{from{opacity:0;translate:-28px 0}to{opacity:1;translate:none}}
@keyframes vc-col-drop{from{opacity:0;translate:0 -12px}to{opacity:1;translate:none}}
@keyframes vc-col-rise{from{opacity:0;translate:0 12px}to{opacity:1;translate:none}}
@keyframes vc-col-tile{from{opacity:0;translate:-14px 18px;scale:.92}60%{opacity:1}to{opacity:1;translate:none;scale:none}}
@keyframes vc-col-snap{0%{scale:.92}55%{scale:1.035}100%{scale:none}}
@keyframes vc-col-bracket{from{opacity:0;scale:1.25}to{opacity:1;scale:none}}
@keyframes vc-col-ring{from{opacity:0;scale:.78}to{opacity:1;scale:none}}
@keyframes vc-col-hero{from{opacity:0;translate:7% 0;scale:.94}35%{opacity:1}to{opacity:1;translate:none;scale:none}}
@keyframes vc-col-wipe{from{clip-path:polygon(0 0,0 0,-20% 100%,-20% 100%)}to{clip-path:polygon(0 0,120% 0,100% 100%,-20% 100%)}}
@keyframes vc-col-grow{from{scale:0 1}to{scale:none}}
@keyframes vc-col-pop{from{opacity:0;scale:.4;rotate:-45deg}to{opacity:1;scale:none;rotate:none}}
@keyframes vc-col-bar{from{opacity:0;scale:0 1}40%{opacity:1}to{opacity:1;scale:none}}
`;
