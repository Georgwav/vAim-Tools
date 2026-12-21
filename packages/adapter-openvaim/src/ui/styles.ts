// Panel and Coach-button styles on top of the shared theme (tokens, motion, kit). Static and small:
// only transform/opacity/clip-path animate, intros are one-shot, nothing runs while hidden or in a round.
import { ensureTheme } from "../theme.js";

export const STYLE_ID = "vc-style";
export const CSS = `
@keyframes vc-panel-in{from{opacity:0;transform:translate3d(36px,0,0);clip-path:inset(0 0 0 100%)}30%{opacity:1}to{opacity:1;transform:none;clip-path:inset(0)}}
@keyframes vc-badge-pop{0%{transform:scale(.4)}55%{transform:scale(1.35)}to{transform:none}}
.vc-coach-btn{position:relative;overflow:hidden;gap:7px}
.vc-coach-btn::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(100deg,transparent 30%,rgba(236,232,225,.16) 50%,transparent 70%);transform:translate3d(-101%,0,0)}
.vc-coach-btn:hover::after{transform:translate3d(101%,0,0);transition:transform var(--vc-t-slow) var(--vc-ease)}
.vc-coach-btn .vc-coach-ico{width:14px;height:14px;flex:none;color:var(--vc-coral)}
.vc-coach-btn .vc-badge{display:inline-grid;place-items:center;min-width:22px;height:16px;padding:0 6px;color:#fff;background:var(--vc-coral);font:700 10px/1 var(--vc-font);letter-spacing:.02em;font-variant-numeric:tabular-nums;clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 50%,calc(100% - 5px) 100%,5px 100%,0 50%)}
.vc-coach-btn .vc-badge[hidden]{display:none}
.vc-coach-btn .vc-badge.is-pop{animation:vc-badge-pop var(--vc-t-slow) var(--vc-ease) both}
html[data-vc-motion=off] .vc-coach-btn .vc-badge,html[data-vc-motion=off] .vc-coach-btn::after{animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){.vc-coach-btn .vc-badge{animation:none!important}.vc-coach-btn::after{display:none}}

.vc-panel{position:fixed;top:64px;right:16px;z-index:2147483000;width:356px;max-height:calc(100vh - 96px);padding:16px 16px 0;
  background:linear-gradient(118deg,transparent 62%,rgba(255,70,85,.07) 62% 63.5%,transparent 63.5%),linear-gradient(180deg,var(--vc-navy-2),var(--vc-navy) 55%);
  box-shadow:inset 0 0 0 1px var(--vc-line),0 18px 40px rgba(0,0,0,.55);contain:layout paint}
.vc-panel[hidden]{display:none}
.vc-panel[data-intro]{--vc-a:vc-panel-in;animation:var(--vc-a) var(--vc-t-intro) var(--vc-ease-snap) both}
.vc-panel:not([data-intro]) :is(.vc-anim,.vc-in,.vc-in::before,.vc-in::after,.vc-in>*){animation:none!important}
.vc-panel[data-intro] .vc-in{--vc-d:200ms}
html[data-vc-motion=reduced] .vc-panel[data-intro]{animation:vc-fade var(--vc-t-fast) linear both}
html[data-vc-motion=off] .vc-panel[data-intro]{animation:none}
@media (prefers-reduced-motion:reduce){.vc-panel[data-intro]{animation:none}}
.vc-panel{--vc-stagger:65ms}
.vc-panel[data-intro] > .vc-anim{--vc-d:200ms}
.vc-panel::before,.vc-panel::after{z-index:2;width:14px;height:14px}

.vc-ph-top{display:flex;align-items:center;gap:8px;height:20px}
.vc-ph-sep{width:4px;height:4px;transform:rotate(45deg);background:var(--vc-paper-faint)}
.vc-close{margin-left:auto;margin-right:-6px;font-size:20px;line-height:1}
.vc-ph-bar{display:block;height:2px;margin:10px 0 12px;background:linear-gradient(90deg,var(--vc-coral) 0 44px,var(--vc-line-2) 44px,transparent)}
.vc-ph-title{display:flex;align-items:flex-end;gap:12px}
.vc-ph-title .vc-title{flex:1;min-width:0;font-size:34px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vc-ph-score{font-size:28px;line-height:.95;color:var(--vc-paper)}
.vc-ph-sub{margin:6px 0 0;color:var(--vc-paper-dim);font-size:12px}

.vc-pstatus{display:flex;align-items:center;gap:10px;height:32px;margin:14px -16px 0;padding:0 16px;background:rgba(11,15,20,.55);box-shadow:inset 0 1px 0 var(--vc-line),inset 0 -1px 0 var(--vc-line)}
.vc-pstatus-text{flex:1;font:600 11px/1 var(--vc-font);letter-spacing:.2em;text-transform:uppercase;color:var(--vc-paper)}
.vc-psec{margin:16px 0 8px}

.vc-clip{--vc-chev:14px;display:grid;grid-template-columns:44px 1fr;gap:4px;min-height:0;margin-bottom:10px;padding:14px 14px calc(var(--vc-chev) + 12px) 12px;cursor:default;
  box-shadow:inset 2px 0 0 var(--vc-coral)}
.vc-clip[data-outcome=won]{box-shadow:inset 2px 0 0 var(--vc-teal)}
.vc-clip[data-outcome=traded],.vc-clip[data-outcome=disengaged]{box-shadow:inset 2px 0 0 var(--vc-amber)}
.vc-clip:hover{translate:0 -2px}
.vc-clip-num{font:700 34px/.9 var(--vc-font);font-stretch:condensed;color:var(--vc-paper-faint);letter-spacing:-.02em;transition:color var(--vc-t) var(--vc-ease),translate var(--vc-t) var(--vc-ease)}
.vc-clip:hover .vc-clip-num{color:var(--vc-gold);translate:2px 0}
.vc-clip-body{min-width:0}
.vc-clip-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
.vc-clip-meta .vc-label{font-size:10px}
.vc-clip-out{height:18px;font-size:9px}
.vc-clip[data-outcome=lost] .vc-clip-out{color:#fff;background:rgba(255,70,85,.5)}
.vc-clip-line{margin:0 0 10px;color:var(--vc-paper);font-size:13px;line-height:1.35}
.vc-row{display:flex;flex-wrap:wrap;gap:6px}
.vc-row{gap:10px}
.vc-row .vc-btn{min-height:30px;padding:0 14px;font-size:11px}
.vc-foot .vc-btn,.vc-warm .vc-btn{min-height:30px;padding:0 14px;font-size:11px}

.vc-warm{display:flex;align-items:center;gap:12px;margin:8px 0 0;overflow:hidden}
.vc-warm{padding-left:20px}
.vc-warm-stripes{position:absolute;left:0;top:0;bottom:0;width:8px;opacity:.55;pointer-events:none}
.vc-warm-text{flex:1;display:flex;flex-direction:column;gap:5px}
.vc-warm-title{font:700 16px/1 var(--vc-font);font-stretch:condensed;text-transform:uppercase;letter-spacing:.02em}
.vc-warm .vc-btn{position:relative;z-index:1}

.vc-foot{position:sticky;bottom:0;display:flex;align-items:center;gap:10px;min-height:48px;margin:14px -16px 0;padding:8px 16px;background:var(--vc-ink);box-shadow:inset 0 1px 0 var(--vc-line)}
.vc-foot-mark{flex:none;width:6px;height:6px;transform:rotate(45deg);background:var(--vc-teal)}
.vc-foot[data-update=pending] .vc-foot-mark{background:var(--vc-coral)}
.vc-foot-text{flex:1;font-size:11px;line-height:1.3;color:var(--vc-paper-dim)}
.vc-foot[data-update=pending] .vc-foot-text{color:var(--vc-paper)}
.vc-carry{display:block;padding:10px 12px;box-shadow:inset 2px 0 0 var(--vc-paper-faint),inset 0 0 0 1px var(--vc-line)}
.vc-carry[data-trend=better]{box-shadow:inset 2px 0 0 var(--vc-teal),inset 0 0 0 1px var(--vc-line)}
.vc-carry[data-trend=worse]{box-shadow:inset 2px 0 0 var(--vc-coral),inset 0 0 0 1px var(--vc-line)}
.vc-carry-line{margin:0 0 6px;color:var(--vc-paper)}
.vc-carry svg{display:block;max-width:100%;height:auto}
.vc-panel .vc-bar{fill:var(--vc-line-2)}
.vc-panel polyline.vc-trend{fill:none;stroke:var(--vc-coral);stroke-width:1.5}.vc-panel circle.vc-trend{fill:var(--vc-coral)}
`;

export function ensureStyles(doc: Document = document): void {
  ensureTheme(doc);
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  (doc.head ?? doc.documentElement).appendChild(style);
}
