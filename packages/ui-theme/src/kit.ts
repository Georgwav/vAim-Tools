// Component styles shared by every Coach surface. All selectors are .vc-* so they never touch openVaim's own UI.
// Hover/press feedback uses transitions on transform/opacity/background only; nothing runs while idle.

export const KIT_CSS = `
.vc-root{font-family:var(--vc-font);color:var(--vc-paper);font-size:13px;line-height:1.4;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;letter-spacing:.01em}
.vc-root *,.vc-root *::before,.vc-root *::after{box-sizing:border-box}
.vc-label{font:600 11px/1.2 var(--vc-font);letter-spacing:.2em;text-transform:uppercase;color:var(--vc-paper-dim)}
.vc-label-gold{color:var(--vc-gold)}
.vc-title{margin:0;font:700 26px/.95 var(--vc-font);font-stretch:condensed;text-transform:uppercase;letter-spacing:.01em;color:var(--vc-paper)}
.vc-num{font:700 22px/1 var(--vc-font);font-stretch:condensed;font-variant-numeric:tabular-nums}
.vc-btn{position:relative;isolation:isolate;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:34px;padding:0 18px;border:0;cursor:pointer;overflow:hidden;
  font:700 12px/1 var(--vc-font);letter-spacing:.14em;text-transform:uppercase;color:var(--vc-paper);background:rgba(236,232,225,.08);clip-path:var(--vc-chamfer-sm);
  transition:transform var(--vc-t-fast) var(--vc-ease),color var(--vc-t-fast) linear,background-color var(--vc-t) var(--vc-ease)}
.vc-btn::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--vc-paper);transform:scaleX(0);transform-origin:left center;transition:transform var(--vc-t) var(--vc-ease)}
.vc-btn:hover::before{transform:none}
.vc-btn:hover{color:var(--vc-navy)}
.vc-btn:active{transform:scale(.97)}
.vc-btn:focus-visible{outline:1px solid var(--vc-gold);outline-offset:2px}
.vc-btn[disabled]{opacity:.4;pointer-events:none}
.vc-btn-primary{background:var(--vc-coral);color:#fff}
.vc-btn-primary::before{background:#fff}
.vc-btn-primary:hover{color:var(--vc-coral)}
.vc-btn-ghost{background:transparent;box-shadow:inset 0 0 0 1px var(--vc-line-2)}
.vc-btn-wide{width:100%;min-height:42px;font-size:14px;letter-spacing:.18em}
.vc-icon-btn{display:inline-grid;place-items:center;width:28px;height:28px;padding:0;border:0;background:transparent;color:var(--vc-paper-dim);cursor:pointer;transition:color var(--vc-t-fast) linear,transform var(--vc-t-fast) var(--vc-ease)}
.vc-icon-btn:hover{color:var(--vc-paper);transform:rotate(90deg)}
.vc-card{position:relative;padding:12px 14px;background:var(--vc-navy-2);clip-path:var(--vc-chamfer);box-shadow:inset 0 0 0 1px var(--vc-line);transition:background-color var(--vc-t) var(--vc-ease),transform var(--vc-t) var(--vc-ease)}
.vc-card:hover{background:var(--vc-navy-3)}
.vc-card-accent{box-shadow:inset 3px 0 0 var(--vc-coral),inset 0 0 0 1px var(--vc-line)}
.vc-brackets{position:relative}
.vc-brackets::before,.vc-brackets::after{content:"";position:absolute;width:10px;height:10px;pointer-events:none;border-color:var(--vc-gold);border-style:solid;opacity:.9;transition:transform var(--vc-t) var(--vc-ease)}
.vc-brackets::before{top:0;left:0;border-width:1px 0 0 1px}
.vc-brackets::after{right:0;bottom:0;border-width:0 1px 1px 0}
.vc-brackets:hover::before{transform:translate(-2px,-2px)}
.vc-brackets:hover::after{transform:translate(2px,2px)}
.vc-chip{display:inline-flex;align-items:center;gap:6px;height:20px;padding:0 8px;font:600 10px/1 var(--vc-font);letter-spacing:.16em;text-transform:uppercase;color:var(--vc-paper-dim);background:rgba(236,232,225,.06);clip-path:var(--vc-slant)}
.vc-chip-coral{color:#fff;background:var(--vc-coral)}
.vc-chip-teal{color:var(--vc-navy);background:var(--vc-teal)}
.vc-chip-gold{color:var(--vc-navy);background:var(--vc-gold)}
.vc-dot{display:inline-block;width:8px;height:8px;transform:rotate(45deg);background:var(--vc-paper-faint)}
.vc-dot[data-health=ok]{background:var(--vc-teal)}
.vc-dot[data-health=degraded]{background:var(--vc-amber)}
.vc-dot[data-health=down]{background:var(--vc-coral);animation:vc-pulse 1.6s ease-in-out infinite}
.vc-rule{height:1px;border:0;margin:12px 0;background:linear-gradient(90deg,var(--vc-line-2),var(--vc-line) 60%,transparent)}
.vc-ticks{height:6px;background:repeating-linear-gradient(90deg,var(--vc-line-2) 0 1px,transparent 1px 8px)}
.vc-stripes{background:repeating-linear-gradient(-45deg,var(--vc-gold) 0 3px,transparent 3px 9px);opacity:.85}
.vc-scroll{overflow:auto;scrollbar-width:thin;scrollbar-color:var(--vc-line-2) transparent}
.vc-scroll::-webkit-scrollbar{width:6px;height:6px}
.vc-scroll::-webkit-scrollbar-thumb{background:var(--vc-line-2)}
.vc-kbd{display:inline-block;min-width:18px;padding:2px 5px;font:600 10px/1 var(--vc-font);text-align:center;color:var(--vc-paper);box-shadow:inset 0 0 0 1px var(--vc-line-2)}
`;
