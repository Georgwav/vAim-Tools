// Lobby (hall) screen: top nav, map picker, drill list, stage, start button, dock. Owner: skin-lobby.
// VALORANT client look: navy panels, paper type in spaced caps, coral for the one primary action and the current
// item, gold for hairline accents (brackets, stripes, counts). Hover/press feedback is transform/opacity only.
// Written with CSS nesting (openVaim runs Electron 44 / Chromium 14x): one long scope prefix instead of a hundred.
// Inside S everything has two ids, so it beats openVaim's one-id rules; !important only where theirs is !important.
import { S, cta, secondary } from "./base.js";

const T = "transition";
const fast = (p: string) => `${p} var(--vc-t-fast) linear`;
const ease = (p: string) => `${p} var(--vc-t) var(--vc-ease)`;
const SPACED = (px: number, em: number) => `font-size:${px}px;font-weight:600;letter-spacing:${em}em;text-transform:uppercase`;

export const LOBBY_CSS = `
${S}{
.hall-root{background:var(--vc-navy)}

/* ---------- top nav ---------- */
.hall-topnav{background:linear-gradient(180deg,#0a1118,#0d1720)!important;border-bottom:1px solid rgba(236,232,225,.09)!important;box-shadow:0 1px 0 rgba(0,0,0,.55);
 .hall-brand{position:relative;margin-right:6px}
 .hall-brand::after{content:"";position:absolute;right:0;top:16px;bottom:16px;width:1px;background:var(--vc-line-2)}
 .hall-tab{position:relative;clip-path:none!important;background:transparent!important;color:var(--vc-paper-dim)!important;
  font-size:13px!important;font-weight:600!important;letter-spacing:.08em!important;padding-inline:14px!important;${T}:${fast("color")},${ease("background-color")}!important}
 .hall-tab::after{content:"";display:block!important;position:absolute;left:14px;right:14px;bottom:2px;width:auto;height:2px;box-shadow:none;background:var(--vc-coral);
  transform:scaleX(0);opacity:0;${T}:${ease("transform")},${ease("opacity")}}
 .hall-tab:hover{color:var(--vc-paper)!important;background:linear-gradient(0deg,rgba(236,232,225,.06),transparent 80%)!important}
 .hall-tab:hover::after{transform:scaleX(.35);opacity:.6}
 .hall-tab.is-active{color:#fff!important;background:linear-gradient(0deg,rgba(236,232,225,.07),transparent 85%)!important}
 .hall-tab.is-active::after{transform:none;opacity:1}
 .hall-tab:active{transform:translateY(1px)}
 @media (max-width:1700px){.hall-tab{padding-inline:11px!important;letter-spacing:.05em!important}.hall-tab::after{left:11px;right:11px}}
 @media (max-width:1366px){.hall-tab{padding-inline:8px!important;font-size:12px!important;letter-spacing:.03em!important}.hall-tab::after{left:8px;right:8px}}
 .hall-sens{background:rgba(236,232,225,.04)!important;border:0!important;border-radius:0!important;box-shadow:inset 0 0 0 1px var(--vc-line-2)!important;clip-path:var(--vc-chamfer-sm)}
 .hall-sens:focus-within{box-shadow:inset 0 0 0 1px var(--vc-paper-dim),inset 0 -2px 0 var(--vc-coral)!important}
 .hall-sens-value{color:var(--vc-coral)!important;font-variant-numeric:tabular-nums}
 .hall-sens-stepper button{color:var(--vc-paper-dim)!important;${T}:${fast("color")}}
 .hall-sens-stepper button:hover{color:var(--vc-paper)!important}
}
.es-bar-btn{color:var(--vc-paper-dim)!important;${T}:${fast("color")},${fast("background-color")}!important;
 &:hover{background:rgba(236,232,225,.06)!important;color:var(--vc-paper)!important}
 &.is-on{border-bottom-color:var(--vc-coral)!important}
 svg{${T}:${ease("transform")}}
 &:hover svg{transform:translateY(-1px)}
}
.es-tools-menu{background:var(--vc-navy-2);border-top:2px solid var(--vc-coral);box-shadow:inset 0 0 0 1px var(--vc-line),0 18px 40px rgba(0,0,0,.6);transform-origin:top right;
 &:not([hidden]){animation:vc-sk-pop var(--vc-t) var(--vc-ease) both}
 .es-bar-btn{letter-spacing:.1em!important}
}

/* ---------- match lobby ---------- */
.es-ml{background:var(--vc-navy);
 .es-ml-side{background:linear-gradient(180deg,var(--vc-navy-2),var(--vc-navy) 60%)!important;border-right:1px solid var(--vc-line)!important}
 .es-ml-stage{background:radial-gradient(circle,rgba(236,232,225,.07) 1px,transparent 1.5px) 0 0/28px 28px,var(--vc-sk-deep)!important}
 .es-ml-stage::before{content:"";position:absolute;z-index:3;top:20px;right:24px;width:104px;height:10px;background:var(--vc-sk-stripes);opacity:.85;pointer-events:none}
 .es-ml-plan::before,.es-ml-plan::after{content:"";position:absolute;z-index:2;width:18px;height:18px;border:solid var(--vc-gold);opacity:.75;pointer-events:none}
 .es-ml-plan::before{left:22px;top:18px;border-width:1px 0 0 1px}
 .es-ml-plan::after{right:22px;bottom:16px;border-width:0 1px 1px 0}

 /* banner (current map) */
 .es-ml-banner{
  .w::after{background:linear-gradient(90deg,rgba(15,25,35,.95),rgba(15,25,35,.4))}
  b{letter-spacing:.03em;color:var(--vc-paper)}
  small{${SPACED(11, .22)};color:var(--vc-gold)}
  .who{${T}:${ease("transform")}}
  &:hover .who{transform:translateX(4px)}
 }

 /* type filter tabs */
 .es-ml-tabs button{font-size:12px!important;font-weight:600!important;letter-spacing:.16em!important;text-transform:uppercase!important;color:var(--vc-paper-faint)!important;${T}:${fast("color")};
  &:is(:hover,.on){color:var(--vc-paper)!important}
  &.on::after{background:var(--vc-coral);transform-origin:center;animation:vc-grow-x var(--vc-t) var(--vc-ease) both}
 }

 /* drill rows */
 .es-ml-row{box-shadow:inset 0 -1px 0 rgba(236,232,225,.05)!important;${T}:${fast("background-color")};
  > div{${T}:${ease("transform")}}
  &:hover{background:linear-gradient(90deg,rgba(236,232,225,.06),rgba(236,232,225,.01))!important}
  &:hover > div{transform:translateX(5px)}
  &:active > div{transform:translateX(3px)}
  h3{font-size:19px!important;letter-spacing:.03em!important;color:rgba(236,232,225,.82)!important}
  p{gap:12px;${SPACED(11, .16)};color:var(--vc-paper-faint)}
  > b{color:var(--vc-paper);font-weight:700}
  &.on{background:linear-gradient(90deg,rgba(255,70,85,.24),rgba(255,70,85,.06) 70%,transparent)!important}
  &.on::before{width:3px;background:var(--vc-coral)}
  &.on::after{content:"";position:absolute;right:14px;top:50%;width:6px;height:6px;margin-top:-3px;background:var(--vc-coral);transform:rotate(45deg)}
  &.on:has(> b,> .es-ml-new)::after{display:none}
  &.on h3{color:#fff!important}
  &.on p{color:var(--vc-paper-dim)}
 }
 .es-ml-new{padding:3px 6px 2px;font-size:10px;font-weight:700;letter-spacing:.16em;color:var(--vc-navy);background:var(--vc-gold);clip-path:var(--vc-slant)}

 /* search, sort, menus */
 .es-ml-under{border-top:1px solid var(--vc-line);background:rgba(10,18,25,.6)}
 .es-ml-under:focus-within{box-shadow:inset 0 2px 0 var(--vc-coral)}
 .es-ml-search input{font-size:14px!important;letter-spacing:.04em!important}
 .es-ml-drop{font-size:12px!important;font-weight:600!important;letter-spacing:.14em!important;text-transform:uppercase}
 :is(.es-ml-menu,.es-ml-guns){background:var(--vc-navy-2);border:1px solid var(--vc-line);border-top:2px solid var(--vc-coral);box-shadow:0 18px 40px rgba(0,0,0,.6)}
 .es-ml-menu{animation:vc-sk-pop var(--vc-t) var(--vc-ease) both;transform-origin:bottom right;
  button{letter-spacing:.06em!important;${T}:${fast("background-color")},${fast("color")}}
  button:hover{background:var(--vc-navy-3)!important}
  button.on{box-shadow:inset 2px 0 0 var(--vc-coral)!important}
 }
 &.is-gun .es-ml-guns{animation:vc-rise var(--vc-t) var(--vc-ease) both}
 .es-ml-guns{
  > div > button[aria-pressed]{background:var(--vc-navy-3)!important;border-color:var(--vc-line)!important;clip-path:var(--vc-chamfer-sm);${T}:${fast("background-color")}}
  > div > button[aria-pressed]:hover{background:#283849!important}
  > div > button.on{background:rgba(255,70,85,.16)!important;border-color:var(--vc-coral)!important}
  h4{letter-spacing:.18em!important;text-transform:uppercase;font-size:11px!important;color:var(--vc-gold)!important}
 }

 /* stage foot: title, facts, controls, start */
 .es-ml-foot{background:linear-gradient(0deg,var(--vc-navy),rgba(15,25,35,.94))!important;border-top:1px solid var(--vc-line)!important;
  &::before{content:"";position:absolute;left:0;top:-1px;width:min(220px,30%);height:1px;background:linear-gradient(90deg,var(--vc-gold),transparent)}
  h1{letter-spacing:.03em!important;color:var(--vc-paper)!important}
 }
 .es-ml-facts{${SPACED(12, .14)};color:var(--vc-paper-faint);.best b{color:var(--vc-paper)}}
 .es-ml-tool{position:relative;color:var(--vc-paper-dim)!important;${T}:${fast("color")},${ease("scale")}!important;
  &::before{content:"";position:absolute;left:calc(50% - 11px);top:calc(50% - 11px);width:22px;height:22px;box-shadow:inset 0 0 0 1px var(--vc-line-2);pointer-events:none;
   rotate:45deg;scale:.6;opacity:0;${T}:${ease("scale")},${ease("opacity")}}
  &:hover{color:#fff!important}
  &:hover::before{scale:1;opacity:1}
  &:active{scale:.9}
  .tip{background:var(--vc-paper);color:var(--vc-navy);${SPACED(10, .16)};font-weight:700;clip-path:var(--vc-slant);padding:5px 12px}
 }
 .es-ml-gunbtn{${T}:${ease("translate")},${fast("background-color")}!important;
  &:hover{translate:0 -2px;background:rgba(236,232,225,.05)!important}
  &:active{translate:0 1px}
 }
 :is(.es-ml-step,.es-ml-flag,.es-ml-gunbtn){small{${SPACED(10, .16)};color:var(--vc-paper-faint)}b{letter-spacing:.03em}}
 .es-ml-step > button{color:var(--vc-paper-faint)!important;${T}:${fast("color")},${ease("transform")}!important;
  &:hover{color:var(--vc-coral)!important}
  &:first-child:active{transform:translateX(-3px)!important}
  &:last-child:active{transform:translateX(3px)!important}
 }
 .es-ml-vers button{letter-spacing:.1em!important;text-transform:uppercase;font-size:13px!important}
 /* map picker */
 .es-ml-fan{background:var(--vc-navy)!important}
 .es-ml-fanhead{background:var(--vc-navy-2)!important;letter-spacing:.06em!important;position:relative;
  &::after{content:"";position:absolute;right:30px;top:50%;width:54px;height:7px;margin-top:-4px;background:var(--vc-sk-stripes);opacity:.85}
 }
 .es-ml-band{
  &::before{background:linear-gradient(90deg,rgba(15,25,35,.96) 0,rgba(15,25,35,.74) 36%,rgba(15,25,35,.1) 100%)}
  .nm{letter-spacing:.06em;${T}:${ease("transform")}}
  .ic{${T}:${ease("transform")}}
  .n{font-size:12px;font-weight:600;letter-spacing:.08em;color:var(--vc-gold)}
  &:is(:hover,:focus-visible) .nm{transform:translateX(6px)}
  &:is(:hover,:focus-visible) .ic{transform:scale(1.08)}
  &:is(.on,:focus-visible)::after{width:4px;background:var(--vc-coral)}
  &.on .ic:not(.is-face,.is-drawn){background-color:var(--vc-coral)}
  &.is-create::before{background:linear-gradient(90deg,rgba(255,70,85,.18),rgba(255,70,85,.02))}
 }
 .es-ml-scene{background:var(--vc-sk-deep);
  &::after{background:linear-gradient(0deg,rgba(15,25,35,.92),rgba(15,25,35,0) 46%),linear-gradient(90deg,rgba(15,25,35,.5),transparent 40%)}
  &::before{content:"";position:absolute;z-index:3;right:28px;top:24px;width:120px;height:9px;background:var(--vc-sk-stripes);opacity:.9;pointer-events:none}
  h2{letter-spacing:.02em!important;color:var(--vc-paper)!important}
  p{${SPACED(13, .24)};color:var(--vc-gold)}
 }
 .es-ml-stats .pan{background:var(--vc-navy-2);border-left:2px solid var(--vc-coral)}
 .es-ml-stats .x{clip-path:var(--vc-chamfer-sm)}
}

/* ---------- buttons from the kit's family (outside the nested block: the builders write whole rules) */
}
${secondary(":is(.es-ml .es-ml-banner .ch,.es-bar-btn.es-bar-support)")}
${S} .es-ml .es-ml-banner .ch{font-size:11px!important;letter-spacing:.18em!important;padding:6px 12px!important;color:var(--vc-paper-dim)!important}
${S} .es-ml .es-ml-banner:hover .ch{--vc-edge:var(--vc-coral);color:#fff!important;background-color:var(--vc-coral)!important}
${S}{.hall-topnav .es-bar-btn.es-bar-support{--vc-edge:rgba(200,170,110,.5);color:var(--vc-gold)!important;letter-spacing:.12em!important;
 &:hover{--vc-edge:var(--vc-gold);color:var(--vc-navy)!important;background-color:var(--vc-gold)!important}}}
/* START TRAINING = FIND MATCH: coral bar in an outer hairline frame (see intro.ts for its entry) */
${cta(".hall-root .es-ml .es-ml-go")}
${S}{.hall-root .es-ml .es-ml-go{position:relative;overflow:hidden;padding:0 40px!important;margin:0 5px;font-size:20px!important;letter-spacing:.07em!important;
 outline:1px solid rgba(236,232,225,.3)!important;outline-offset:5px!important;
 &:hover{outline-color:rgba(236,232,225,.6)!important}
 &::before{${T}:${ease("translate")}}
 &:hover::before{translate:4px 0}
 /* light sweep (the intro turns this layer into the coral cover the label fades out of) */
 &::after{content:"";position:absolute;top:0;bottom:0;left:0;width:45%;pointer-events:none;background:linear-gradient(100deg,transparent,rgba(255,255,255,.28),transparent);
  translate:-120% 0;transform:skewX(-18deg);${T}:translate 0s}
 &:hover::after{translate:320% 0;${T}:translate .7s var(--vc-ease)}
}}
${S}{
/* ---------- Discord dock ---------- */
.es-discord-panel{background:var(--vc-navy-2);border-top:2px solid var(--vc-coral);box-shadow:0 16px 38px rgba(0,0,0,.45),inset 0 0 0 1px var(--vc-line);
 &::after{content:"";position:absolute;right:6px;bottom:6px;width:10px;height:10px;border:solid var(--vc-gold);border-width:0 1px 1px 0;opacity:.8;${T}:${ease("transform")}}
 &:is(:hover,:focus-visible){background:var(--vc-navy-3);outline:1px solid var(--vc-line-2);outline-offset:2px}
 &:hover::after{transform:translate(2px,2px)}
 > strong{letter-spacing:.03em;font-weight:700}
}
.es-discord-panel-head{color:var(--vc-coral);letter-spacing:.2em;font-weight:600}
.es-discord-panel-action{letter-spacing:.16em;color:var(--vc-paper-dim)}
.es-discord-toggle{background:var(--vc-navy-2)}
}

@keyframes vc-sk-pop{from{opacity:0;transform:translate3d(0,-6px,0) scale(.98)}to{opacity:1;transform:none}}
html[data-vc-skin][data-vc-motion=off] :is(.es-tools-menu,.es-ml-menu,.es-ml-guns),html[data-vc-skin][data-vc-motion=off] .es-ml-tabs button.on::after{animation:none!important}
@media (prefers-reduced-motion:reduce){html[data-vc-skin] :is(.es-tools-menu,.es-ml-menu,.es-ml-guns){animation:none!important}}
`;
