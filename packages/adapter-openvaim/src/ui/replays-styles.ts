// Replays screen styles on top of the shared theme (tokens, motion, kit). Static text, added once.
// Only transform/opacity animate; the intro is one-shot (gated on [data-intro]); hover feedback is transitions only;
// off-screen cards skip layout and paint (content-visibility). Motion follows html[data-vc-motion] and the OS setting.
import { minifyCss } from "@vaim-coach/ui-theme";
import { ensureTheme } from "../theme.js";

export const REPLAYS_STYLE_ID = "vc-replays-style";
const RM = "@media (prefers-reduced-motion:reduce)";
const OFF = "html[data-vc-motion=off]";
const ease = (p: string, t = "var(--vc-t)") => `${p} ${t} var(--vc-ease)`;

export const REPLAYS_CSS = minifyCss(`
@keyframes vc-rp-in{from{opacity:0;transform:translate3d(0,26px,0) scale(.97)}to{opacity:1;transform:none}}
@keyframes vc-rp-spin{from{transform:rotate(45deg)}to{transform:rotate(405deg)}}
.vc-rp{position:fixed;left:0;right:0;bottom:0;top:var(--vc-rp-top,0px);z-index:2147482000;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;contain:strict;
  --vc-stagger:50ms;--vc-win:var(--vc-teal);--vc-loss:var(--vc-coral);
  background:radial-gradient(circle,rgba(236,232,225,.05) 1px,transparent 1.5px) 0 0/28px 28px,
    radial-gradient(ellipse 70% 55% at 78% -8%,rgba(255,70,85,.10),transparent 62%),
    radial-gradient(ellipse 60% 50% at 0% 100%,rgba(111,116,255,.07),transparent 60%),
    linear-gradient(180deg,#0d1620,var(--vc-navy) 38%,#0b1219)}
.vc-rp[hidden]{display:none}
.vc-rp{container:vc-rp/inline-size}
.vc-rp[data-embed]{top:var(--vc-rp-top,0px);left:var(--vc-rp-left,0px);width:var(--vc-rp-width,100vw);height:var(--vc-rp-height,100vh);right:auto;bottom:auto;
  box-shadow:inset 1px 0 0 var(--vc-line)}
.vc-rp[data-intro]{animation:vc-fade 200ms linear both}
.vc-rp:not([data-intro]) .vc-anim{animation:none!important}

/* decoration: gold stripes, a coral slash and the outlined word, like the client's collection screens */
.vc-rp-deco{position:absolute;inset:0 0 auto 0;height:300px;overflow:hidden;pointer-events:none}
.vc-rp-stripes{position:absolute;top:22px;right:56px;width:132px;height:10px;background:repeating-linear-gradient(-55deg,var(--vc-gold) 0 3px,transparent 3px 9px);opacity:.8}
.vc-rp-slash{position:absolute;top:-30px;right:36%;width:1px;height:230px;background:linear-gradient(180deg,transparent,rgba(255,70,85,.45) 40%,transparent);transform:rotate(32deg);transform-origin:top}
.vc-rp-ghost{position:absolute;right:40px;top:44px;font:700 230px/.8 var(--vc-font);font-stretch:condensed;text-transform:uppercase;letter-spacing:-.01em;color:transparent;-webkit-text-stroke:1px rgba(236,232,225,.055);white-space:nowrap}

.vc-rp-wrap{position:relative;max-width:1720px;margin:0 auto;padding:22px 56px 72px}
.vc-rp-head{display:flex;align-items:flex-end;justify-content:space-between;gap:32px}
.vc-rp-headl{min-width:0}
.vc-rp-back{display:flex;align-items:center;gap:10px;height:28px;margin:0 0 22px -8px;padding:0 10px 0 8px;border:0;background:transparent;cursor:pointer;
  font:600 11px/1 var(--vc-font);letter-spacing:.22em;text-transform:uppercase;color:var(--vc-paper-dim);transition:color var(--vc-t-fast) linear}
.vc-rp-back:hover{color:var(--vc-paper)}
.vc-rp-back:focus-visible{outline:1px solid var(--vc-gold);outline-offset:2px}
.vc-rp-back-ico{width:12px;height:12px;transition:${ease("transform", "var(--vc-t-fast)")}}
.vc-rp-back:hover .vc-rp-back-ico{transform:translate3d(-3px,0,0)}
.vc-rp-back .vc-kbd{color:var(--vc-paper-faint)}
.vc-rp-kicker{display:block}
.vc-rp-title{margin:10px 0 0;font:700 84px/.84 var(--vc-font);font-stretch:condensed;text-transform:uppercase;letter-spacing:0;color:var(--vc-paper)}
.vc-rp-bar{display:block;width:440px;max-width:60vw;height:3px;margin:18px 0 14px;transform-origin:left center;background:linear-gradient(90deg,var(--vc-coral) 0 72px,var(--vc-line-2) 72px 70%,transparent)}
.vc-rp-sub{margin:0;font:600 12px/1 var(--vc-font);letter-spacing:.22em;text-transform:uppercase;color:var(--vc-paper-dim)}

.vc-rp-stats{display:flex;gap:6px;flex:none}
.vc-rp-stats[hidden]{display:none}
.vc-rp-stat{position:relative;min-width:150px;padding:16px 20px 14px;background:linear-gradient(180deg,rgba(31,45,58,.78),rgba(22,34,46,.78));clip-path:var(--vc-chamfer);box-shadow:inset 0 0 0 1px var(--vc-line)}
.vc-rp-stat::before{content:"";position:absolute;left:20px;top:0;width:26px;height:2px;background:var(--vc-gold)}
.vc-rp-stat .vc-label{font-size:10px}
.vc-rp-stat-v{display:flex;align-items:baseline;gap:12px;margin-top:10px;font:700 38px/.9 var(--vc-font);font-stretch:condensed;font-variant-numeric:tabular-nums;color:var(--vc-paper)}
.vc-rp-stat-v small{margin-left:2px;font-size:15px;color:var(--vc-paper-faint)}
.vc-rp-stat[data-on=true] .vc-rp-stat-v{color:var(--vc-coral)}
.vc-rp-stat[data-on=true]{box-shadow:inset 0 0 0 1px var(--vc-line),inset 0 -2px 0 var(--vc-coral)}
.vc-rp-w{color:var(--vc-win)}.vc-rp-l{color:var(--vc-loss)}.vc-rp-d{color:var(--vc-paper-dim)}

/* sort and filter bar: sticks to the top while the grid scrolls */
.vc-rp-filters{position:sticky;top:0;z-index:4;display:flex;flex-wrap:wrap;align-items:center;gap:10px 30px;margin:30px -56px 26px;padding:12px 56px;
  background:rgba(10,16,23,.94);box-shadow:inset 0 1px 0 var(--vc-line),inset 0 -1px 0 var(--vc-line),0 10px 24px rgba(0,0,0,.25)}
.vc-rp-filters[hidden]{display:none}
.vc-rp-group{display:flex;align-items:center;gap:12px;min-width:0}
.vc-rp-group > .vc-label{font-size:10px;color:var(--vc-paper-faint)}
.vc-rp-group-map{order:9;flex:1 1 100%;padding-top:10px;box-shadow:inset 0 1px 0 var(--vc-line)}
.vc-rp-seg{display:flex;flex-wrap:wrap;gap:2px}
.vc-rp-opt{position:relative;height:30px;padding:0 14px;border:0;cursor:pointer;background:rgba(236,232,225,.05);color:var(--vc-paper-dim);
  font:600 11px/1 var(--vc-font);letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;
  transition:color var(--vc-t-fast) linear,background-color var(--vc-t-fast) linear}
.vc-rp-seg > .vc-rp-opt:first-child{clip-path:polygon(6px 0,100% 0,100% 100%,0 100%,0 6px)}
.vc-rp-seg > .vc-rp-opt:last-child{clip-path:polygon(0 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%)}
.vc-rp-seg > .vc-rp-opt:only-child{clip-path:var(--vc-chamfer-sm)}
.vc-rp-opt:hover{color:var(--vc-paper);background:rgba(236,232,225,.11)}
.vc-rp-opt[aria-pressed=true]{color:var(--vc-navy);background:var(--vc-paper)}
.vc-rp-opt::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--vc-coral);transform:scaleX(0);transition:${ease("transform")}}
.vc-rp-opt[aria-pressed=true]::after{transform:none}
.vc-rp-opt:focus-visible,.vc-rp-toggle:focus-visible{outline:1px solid var(--vc-gold);outline-offset:2px}
.vc-rp-toggle{display:inline-flex;align-items:center;gap:10px;height:30px;padding:0 14px 0 12px;border:0;cursor:pointer;background:transparent;clip-path:var(--vc-chamfer-sm);
  box-shadow:inset 0 0 0 1px var(--vc-line-2);color:var(--vc-paper-dim);font:600 11px/1 var(--vc-font);letter-spacing:.14em;text-transform:uppercase;
  transition:color var(--vc-t-fast) linear,box-shadow var(--vc-t-fast) linear}
.vc-rp-toggle i{width:9px;height:9px;transform:rotate(45deg);box-shadow:inset 0 0 0 1px var(--vc-paper-dim);transition:${ease("transform")}}
.vc-rp-toggle:hover{color:var(--vc-paper)}
.vc-rp-toggle[aria-pressed=true]{color:#fff;box-shadow:inset 0 0 0 1px var(--vc-coral)}
.vc-rp-toggle[aria-pressed=true] i{background:var(--vc-coral);box-shadow:none;transform:rotate(225deg)}
.vc-rp-count{margin-left:auto;font-size:10px;color:var(--vc-paper-faint);white-space:nowrap}

/* cards */
.vc-rp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:18px}
.vc-rp-card{position:relative;display:flex;flex-direction:column;min-width:0;padding:0;border:0;margin:0;text-align:left;font:inherit;color:inherit;cursor:pointer;
  background:var(--vc-navy-2);clip-path:var(--vc-chamfer);box-shadow:inset 0 0 0 1px var(--vc-line);
  content-visibility:auto;contain-intrinsic-size:auto 232px;transition:${ease("transform")},background-color var(--vc-t) var(--vc-ease)}
.vc-rp-card[hidden]{display:none}
.vc-rp-card:not(:disabled):hover{transform:translate3d(0,-4px,0);background:var(--vc-navy-3)}
.vc-rp-card:not(:disabled):active{transform:translate3d(0,-2px,0) scale(.99)}
.vc-rp-card:focus-visible{outline:none;box-shadow:inset 0 0 0 1px var(--vc-gold)}
.vc-rp-card:disabled{cursor:default}
.vc-rp-card::before,.vc-rp-card::after{content:"";position:absolute;z-index:3;width:14px;height:14px;border:solid var(--vc-gold);pointer-events:none;opacity:0;transition:${ease("opacity")},${ease("transform")}}
.vc-rp-card::before{top:6px;right:6px;border-width:1px 1px 0 0;transform:translate3d(-4px,4px,0)}
.vc-rp-card::after{bottom:6px;left:6px;border-width:0 0 1px 1px;transform:translate3d(4px,-4px,0)}
.vc-rp-card:not(:disabled):hover::before,.vc-rp-card:not(:disabled):hover::after,.vc-rp-card:focus-visible::before,.vc-rp-card:focus-visible::after{opacity:.95;transform:none}
.vc-rp-card[data-result=win]{--vc-rc:var(--vc-win)}
.vc-rp-card[data-result=loss]{--vc-rc:var(--vc-loss)}
.vc-rp-card[data-result=draw],.vc-rp-card[data-result=none]{--vc-rc:var(--vc-paper-faint)}
.vc-rp-edge{position:absolute;z-index:2;left:0;top:var(--vc-cut);bottom:0;width:3px;background:var(--vc-rc)}

.vc-rp-art{position:relative;height:154px;overflow:hidden;isolation:isolate;
  background:linear-gradient(120deg,transparent 58%,rgba(236,232,225,.05) 58% 59%,transparent 59%),
    linear-gradient(135deg,hsl(var(--vc-rp-h,220) 34% 24%),hsl(calc(var(--vc-rp-h,220) + 30) 30% 13%) 72%)}
.vc-rp-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:${ease("transform", "var(--vc-t-slow)")}}
.vc-rp-card:not(:disabled):hover .vc-rp-art img{transform:scale(1.06)}
.vc-rp-card:disabled .vc-rp-art img{filter:grayscale(.75) brightness(.6)}
.vc-rp-wm{position:absolute;right:-6px;bottom:-22px;font:700 104px/1 var(--vc-font);font-stretch:condensed;text-transform:uppercase;white-space:nowrap;color:transparent;-webkit-text-stroke:1px rgba(236,232,225,.13)}
.vc-rp-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,15,20,.5),transparent 34%,transparent 46%,rgba(11,15,20,.92)),linear-gradient(90deg,color-mix(in srgb,var(--vc-rc) 22%,transparent),transparent 42%)}
.vc-rp-res{position:absolute;left:14px;top:12px;display:inline-flex;align-items:center;height:20px;padding:0 10px;clip-path:var(--vc-slant);
  font:700 10px/1 var(--vc-font);letter-spacing:.2em;text-transform:uppercase;color:var(--vc-navy);background:var(--vc-rc)}
.vc-rp-card[data-result=loss] .vc-rp-res{color:#fff}
.vc-rp-card[data-result=draw] .vc-rp-res{color:var(--vc-navy);background:var(--vc-paper)}
.vc-rp-when{position:absolute;right:16px;top:15px;font:600 10px/1 var(--vc-font);letter-spacing:.18em;text-transform:uppercase;color:var(--vc-paper);text-shadow:0 1px 2px rgba(0,0,0,.6)}
.vc-rp-name{position:absolute;left:16px;bottom:12px;right:110px;display:flex;flex-direction:column;gap:6px}
.vc-rp-map{margin:0;font:700 34px/.86 var(--vc-font);font-stretch:condensed;text-transform:uppercase;letter-spacing:.01em;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.45)}
.vc-rp-mode{font:600 10px/1 var(--vc-font);letter-spacing:.2em;text-transform:uppercase;color:var(--vc-paper-dim)}
.vc-rp-score{position:absolute;right:16px;bottom:12px;font:700 32px/.86 var(--vc-font);font-stretch:condensed;font-variant-numeric:tabular-nums;color:var(--vc-rc);text-shadow:0 2px 10px rgba(0,0,0,.45)}
.vc-rp-card[data-result=draw] .vc-rp-score,.vc-rp-card[data-result=none] .vc-rp-score{color:var(--vc-paper)}
.vc-rp-play{position:absolute;left:50%;top:44%;display:grid;place-items:center;width:52px;height:52px;margin:-26px 0 0 -26px;color:#fff;background:var(--vc-coral);
  clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);opacity:0;transform:scale(.6);transition:${ease("opacity", "var(--vc-t-fast)")},${ease("transform")}}
.vc-rp-play-ico{width:18px;height:18px;margin-left:2px}
.vc-rp-card:hover .vc-rp-play,.vc-rp-card:focus-visible .vc-rp-play{opacity:1;transform:none}
.vc-rp-state{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:12px;padding-top:42px;background:rgba(11,15,20,.6)}
.vc-rp-state::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:repeating-linear-gradient(-55deg,var(--vc-gold) 0 3px,transparent 3px 9px);opacity:.6}
.vc-rp-spin{width:16px;height:16px;transform:rotate(45deg);box-shadow:inset 0 0 0 2px var(--vc-gold)}
.vc-rp-card[data-status=analyzing] .vc-rp-spin{animation:vc-rp-spin 1.8s var(--vc-ease-snap) infinite}
.vc-rp-card[data-status=failed] .vc-rp-spin{box-shadow:inset 0 0 0 2px var(--vc-coral)}
.vc-rp-state-text{font:600 11px/1 var(--vc-font);letter-spacing:.2em;text-transform:uppercase;color:var(--vc-gold)}
.vc-rp-card[data-status=failed] .vc-rp-state-text{color:var(--vc-coral)}

.vc-rp-body{display:flex;align-items:center;gap:22px;min-height:66px;padding:12px 16px 12px 19px}
.vc-rp-who{display:flex;flex-direction:column;gap:6px;min-width:0}
.vc-rp-who .vc-label{font-size:9px;color:var(--vc-paper-faint)}
.vc-rp-who strong{font:700 15px/1 var(--vc-font);letter-spacing:.06em;text-transform:uppercase;color:var(--vc-paper);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vc-rp-chip{margin-left:auto;flex:none;height:22px}
.vc-rp-card:disabled .vc-rp-body{opacity:.55}

.vc-rp-skel{display:block;height:220px;background:linear-gradient(180deg,var(--vc-navy-3) 0 154px,var(--vc-navy-2) 154px);clip-path:var(--vc-chamfer);box-shadow:inset 0 0 0 1px var(--vc-line)}
.vc-rp:not([data-intro]) .vc-rp-skel{animation:vc-pulse 1.6s ease-in-out infinite}

.vc-rp-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;min-height:44vh;text-align:center}
.vc-rp-empty[hidden]{display:none}
.vc-rp-empty-mark{display:grid;place-items:center;width:64px;height:64px;margin-bottom:6px;color:var(--vc-coral);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);background:rgba(255,70,85,.12);box-shadow:inset 0 0 0 1px rgba(255,70,85,.5)}
.vc-rp-empty-ico{width:22px;height:22px;margin-left:2px}
.vc-rp-empty-title{font-size:44px}
.vc-rp-empty-text{margin:0;color:var(--vc-paper-dim);font-size:14px;letter-spacing:.04em}
.vc-rp-empty .vc-btn{margin-top:8px}
.vc-rp-empty{animation:vc-rise var(--vc-t-slow) var(--vc-ease) both}

@container vc-rp (max-width:1366px){.vc-rp-wrap{padding-inline:36px}.vc-rp-filters{margin-inline:-36px;padding-inline:36px}.vc-rp-title{font-size:64px}.vc-rp-stat{min-width:120px}.vc-rp-ghost{font-size:170px}}
@container vc-rp (max-width:1100px){
  .vc-rp-wrap{padding:18px 26px 48px}.vc-rp-filters{margin:20px -26px 18px;padding:10px 26px;gap:8px 18px}
  .vc-rp-head{flex-wrap:wrap;gap:18px}.vc-rp-back{margin-bottom:14px}.vc-rp-title{font-size:52px}.vc-rp-bar{width:300px;margin:14px 0 10px}
  .vc-rp-stat{min-width:0;padding:12px 16px 10px}.vc-rp-stat-v{font-size:28px}.vc-rp-ghost{font-size:120px;right:20px}.vc-rp-stripes{right:26px}
  .vc-rp-grid{grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}
  .vc-rp-art{height:132px}.vc-rp-map{font-size:28px}.vc-rp-score{font-size:26px}.vc-rp-wm{font-size:84px}.vc-rp-card{contain-intrinsic-size:auto 204px}}
@container vc-rp (max-width:640px){
  .vc-rp-wrap{padding-inline:16px}.vc-rp-filters{margin-inline:-16px;padding-inline:16px}.vc-rp-title{font-size:42px}
  .vc-rp-stats{width:100%}.vc-rp-stat{flex:1}.vc-rp-grid{grid-template-columns:1fr}.vc-rp-count{margin-left:0}}
${OFF} .vc-rp *,${OFF} .vc-rp *::before,${OFF} .vc-rp *::after{animation:none!important;transition:none!important}
${OFF} .vc-rp{animation:none!important}
${RM}{.vc-rp,.vc-rp *,.vc-rp *::before,.vc-rp *::after{animation:none!important;transition:none!important}}
`);

export function ensureReplaysStyles(doc: Document = document): void {
  ensureTheme(doc);
  if (doc.getElementById(REPLAYS_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = REPLAYS_STYLE_ID;
  style.textContent = REPLAYS_CSS;
  (doc.head ?? doc.documentElement).appendChild(style);
}
