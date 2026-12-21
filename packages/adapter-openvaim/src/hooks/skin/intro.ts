// Choreographed lobby intro (like the VALORANT client load, ref 04-lobby-load-frames). Owner: skin-lobby.
//
// One-shot: watchIntro() sets html[data-vc-intro] when the lobby appears (first time on the page, and when the
// player comes back from a round) and removes it when the last animation has ended, so openVaim's Vue re-renders
// never replay it. Never while a round runs (CSS also refuses under body.al-training-active).
//
// openVaim forces `transform:none !important` on every lobby button, which also beats animations. So the keyframes
// move things with the individual `translate` / `scale` properties (which that rule does not touch), plus opacity and
// clip-path: all compositor-only.
//
// Timeline (ms): 0 nav fades in, tabs drop · 150 right-hand nav items in · 280 background wipes in diagonally ·
// 420 coral mark flashes · 620 side panel slides in · 760 rows/map bands drop in, staggered · 1050 stage foot rises ·
// 1130 the current drill row scales up last like the "ready" card · 1120 controls drop in like the slots (clip from
// the top) · 1220 START TRAINING = FIND MATCH: a thin coral strip at the top of its frame runs left to right, then
// grows down into the bar · 1560 its label fades in · ~1900 done.
import { inRound } from "../page.js";
import { watchPage, onRoundChange } from "../page-watch.js";

export const INTRO_ATTR = "data-vc-intro";
/** Attribute stays this long; must cover the longest delay + duration below. */
export const INTRO_MS = 2100;
const LOBBY = ".hall-root .es-ml";

/** Full intro only with motion "full", never during a round, never with a reduced-motion preference. */
/** Two ids like the lobby rules (base.ts S) plus more attributes, so intro overrides win over the resting skin. */
const I = `html[data-vc-skin][${INTRO_ATTR}][data-vc-motion=full]:not(#vc):not(#es) body:not(.al-training-active)`;
const IR = `html[data-vc-skin][${INTRO_ATTR}][data-vc-motion=reduced] body:not(.al-training-active)`;
const E = "var(--vc-ease)";
const a = (name: string, ms: number, delay: number, ease = E) => `animation:${name} ${ms}ms ${ease} ${delay}ms both`;
/** One after another by position among siblings (capped); a plain delay where sibling-index() is unknown. */
const seq = (name: string, ms: number, base: number, step: number, cap: number) =>
  `${a(name, ms, base)};animation-delay:calc(${base}ms + min(sibling-index() - 1,${cap}) * ${step}ms)`;

export const INTRO_CSS = `
@keyframes vc-sk-fade{from{opacity:0}to{opacity:1}}
@keyframes vc-sk-drop{from{opacity:0;translate:0 -16px}to{opacity:1;translate:none}}
@keyframes vc-sk-left{from{opacity:0;translate:-36px 0}to{opacity:1;translate:none}}
@keyframes vc-sk-right{from{opacity:0;translate:36px 0}to{opacity:1;translate:none}}
@keyframes vc-sk-rise{from{opacity:0;translate:0 18px}to{opacity:1;translate:none}}
@keyframes vc-sk-wipe{from{clip-path:polygon(0 0,0 0,-40% 100%,-40% 100%)}to{clip-path:polygon(0 0,140% 0,100% 100%,-40% 100%)}}
@keyframes vc-sk-mark{0%{opacity:0;scale:1.5}22%{opacity:1;scale:1}62%{opacity:1;scale:1}100%{opacity:0;scale:.94}}
@keyframes vc-sk-strip{0%{opacity:0;scale:0 .07}6%{opacity:1}42%{scale:1 .07}100%{opacity:1;scale:1 1}}
@keyframes vc-sk-slot{from{opacity:0;translate:0 -14px;clip-path:inset(0 0 100% 0)}to{opacity:1;translate:none;clip-path:inset(0 0 -40% 0)}}
@keyframes vc-sk-ready{0%{opacity:0;scale:1.06}45%{opacity:1;scale:.99}100%{opacity:1;scale:1}}
@keyframes vc-sk-pop{from{opacity:0;scale:.4}to{opacity:1;scale:1}}
@keyframes vc-sk-uncover{from{opacity:1}to{opacity:0}}
@keyframes vc-sk-tl{from{opacity:0;translate:-10px -10px}to{opacity:.75;translate:none}}
@keyframes vc-sk-br{from{opacity:0;translate:10px 10px}to{opacity:.75;translate:none}}
@media (prefers-reduced-motion:no-preference){
${I}{
/* nav */
.hall-topnav{${a("vc-sk-fade", 360, 0)};
 .hall-brand{${a("vc-sk-left", 420, 60)}}
 :is(.es-bar,.hall-topnav-right){${a("vc-sk-right", 420, 150)}}
 .hall-tab{${seq("vc-sk-drop", 360, 90, 40, 8)}}
}
.es-discord-stack{${a("vc-sk-right", 520, 700)}}
.es-discord-toggle{${a("vc-sk-fade", 300, 800)}}
.es-ml{
 /* background: diagonal wipe, then the coral mark flashes in the middle of the stage */
 :is(.es-ml-plan,.es-ml-scene > i){${a("vc-sk-wipe", 620, 280, "var(--vc-ease-snap)")}}
 &::after{content:"";position:absolute;z-index:8;pointer-events:none;width:84px;height:72px;top:calc(50% - 36px);
  left:calc(var(--side) + (100% - var(--side)) / 2 - 42px);background:var(--vc-coral);
  clip-path:polygon(0 0,30% 0,50% 58%,70% 0,100% 0,60% 100%,40% 100%);${a("vc-sk-mark", 640, 420, "linear")}}
 .es-ml-fanedge{${a("vc-sk-fade", 300, 200, "linear")}}
 :is(.es-ml-stage,.es-ml-scene)::before{${a("vc-sk-fade", 400, 900)}}
 .es-ml-plan::before{${a("vc-sk-tl", 420, 760)}}
 .es-ml-plan::after{${a("vc-sk-br", 420, 820)}}
 /* side panel; rows, map bands and type tabs drop in one after another */
 .es-ml-side{${a("vc-sk-left", 520, 620)}}
 .es-ml-banner .who{${a("vc-sk-left", 460, 760)}}
 .es-ml-fanhead{${a("vc-sk-left", 460, 640)}}
 .es-ml-list > .es-ml-row{${seq("vc-sk-left", 420, 780, 40, 14)}}
 .es-ml-fan > .es-ml-band{${seq("vc-sk-left", 420, 690, 32, 18)}}
 .es-ml-tabs > button{${seq("vc-sk-drop", 320, 760, 35, 8)}}
 .es-ml-under{${a("vc-sk-fade", 400, 1000)}}
 .es-ml-scene > div{${a("vc-sk-rise", 520, 1000)}}
 /* stage foot: title, controls, then the start button grows from a coral strip and its label fades in */
 .es-ml-foot{${a("vc-sk-fade", 320, 980)}}
 .es-ml-who{${a("vc-sk-rise", 460, 1050)}}
 .es-ml-tools > .es-ml-tool{${seq("vc-sk-pop", 360, 1100, 45, 6)}}
 .es-ml-act > :not(.es-ml-go){${seq("vc-sk-slot", 460, 1120, 60, 6)}}
 .es-ml-list > .es-ml-row.on{${a("vc-sk-ready", 560, 1130)}}
 .es-ml-go{transform-origin:left top;${a("vc-sk-strip", 600, 1220, "var(--vc-ease-snap)")}}
 .es-ml-go::after{width:auto;right:0;background:var(--vc-coral);translate:none;transition:none;${a("vc-sk-uncover", 320, 1560, "linear")}}
}
}
/* reduced motion: one short fade of the board, nothing moves */
${IR} :is(.hall-topnav,.hall-board-body){animation:vc-sk-fade var(--vc-t) linear both}
}
`;

/** Is the lobby really on screen (not behind a results screen or hidden)? Permissive where layout is unavailable. */
function onScreen(doc: Document, lobby: Element): boolean {
  const r = lobby.getBoundingClientRect();
  if (!r.width || !r.height) return !doc.documentElement.getBoundingClientRect().width; // no layout engine (tests): allow
  if (typeof doc.elementFromPoint !== "function") return true;
  const hit = doc.elementFromPoint(r.left + Math.min(40, r.width / 2), r.top + r.height / 2);
  return !hit || lobby.contains(hit);
}

const watching = new WeakMap<Document, () => void>();

/**
 * Starts watching for the lobby to appear and plays the intro once per appearance: the first time on this page and
 * after each round (not on tab switches inside the lobby). Idempotent per document. Returns a stop function.
 */
export function watchIntro(doc: Document = document): () => void {
  const existing = watching.get(doc);
  if (existing) return existing;
  const root = doc.documentElement;
  let last: Element | null = null;
  let played = false;
  let pending = false; // came back from a round: play when the lobby is next on screen
  let timer: ReturnType<typeof setTimeout> | undefined;

  const end = () => {
    if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
    root.removeAttribute(INTRO_ATTR);
  };
  const play = () => {
    if (timer !== undefined) return;
    if (!root.hasAttribute("data-vc-skin") || root.getAttribute("data-vc-motion") === "off") return;
    root.setAttribute(INTRO_ATTR, "");
    timer = setTimeout(end, INTRO_MS);
  };
  const check = () => {
    try {
      if (inRound()) { pending = played; end(); return; }
      const lobby = doc.querySelector(LOBBY);
      if (!lobby) return;
      const fresh = lobby !== last;
      if (!(fresh && !played) && !pending) { last = lobby; return; }
      if (!onScreen(doc, lobby)) return;
      last = lobby; played = true; pending = false;
      play();
    } catch { /* never into the game */ }
  };

  const observer = watchPage(check, { childList: true, subtree: true });
  const stopRound = onRoundChange((playing) => { if (playing) { pending = played; end(); } else check(); });
  check();

  const stop = () => {
    try { observer.disconnect(); } catch { /* already gone */ }
    stopRound();
    end();
    watching.delete(doc);
  };
  watching.set(doc, stop);
  return stop;
}
