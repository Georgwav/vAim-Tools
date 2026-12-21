// Panel and badge styles. Small and static: no animations that run during a round, no blur.
export const STYLE_ID = "vc-style";
export const CSS = `
.vc-coach-btn{position:relative}
.vc-coach-btn .vc-badge{position:absolute;top:-4px;right:-6px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#ff4655;color:#fff;font:700 11px/16px system-ui,sans-serif;text-align:center}
.vc-coach-btn .vc-badge[hidden]{display:none}
.vc-panel{position:fixed;top:64px;right:16px;z-index:2147483000;width:340px;max-height:calc(100vh - 96px);overflow:auto;box-sizing:border-box;padding:14px;border-top:3px solid #ff4655;background:rgba(15,19,24,.97);color:#ece8e1;font:13px/1.4 system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.5)}
.vc-panel[hidden]{display:none}
.vc-panel header{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.vc-panel h2{flex:1;margin:0;font-size:15px;letter-spacing:.04em;text-transform:uppercase}
.vc-panel .vc-dot{width:9px;height:9px;border-radius:50%;background:#888}
.vc-panel .vc-dot[data-health=ok]{background:#3ddc84}.vc-panel .vc-dot[data-health=degraded]{background:#ffb020}.vc-panel .vc-dot[data-health=down]{background:#ff4655}
.vc-panel button{cursor:pointer;border:0;background:rgba(236,232,225,.12);color:inherit;font:inherit;font-weight:700;text-transform:uppercase;padding:6px 14px;transform:skewX(-8deg)}
.vc-panel button:hover{background:rgba(236,232,225,.24)}
.vc-panel button.vc-primary{background:#ff4655;color:#fff}.vc-panel button.vc-primary:hover{background:#ff6370}
.vc-panel .vc-close{background:none;font-size:18px;padding:0 4px}
.vc-panel .vc-summary{margin:0 0 10px;color:#b8b4ad}
.vc-panel .vc-clip{padding:8px;margin-bottom:8px;border-left:3px solid #ff4655;background:rgba(255,255,255,.05)}
.vc-panel .vc-clip.is-reviewed{opacity:.6;border-left-color:#3ddc84}
.vc-panel .vc-clip p{margin:0 0 6px}
.vc-panel .vc-row{display:flex;flex-wrap:wrap;gap:8px}
.vc-panel h3{margin:12px 0 6px;font-size:12px;text-transform:uppercase;color:#b8b4ad}
.vc-panel .vc-foot{margin-top:12px;display:flex;align-items:center;gap:8px;color:#b8b4ad}
.vc-panel .vc-foot span{flex:1}
.vc-panel .vc-empty{color:#b8b4ad}
.vc-panel .vc-carry{padding:8px;margin-bottom:8px;border-left:3px solid #b8b4ad;background:rgba(255,255,255,.05)}
.vc-panel .vc-carry[data-trend=better]{border-left-color:#3ddc84}.vc-panel .vc-carry[data-trend=worse]{border-left-color:#ff4655}
.vc-panel .vc-carry p{margin:0 0 6px}
.vc-panel .vc-carry svg{display:block;max-width:100%;height:auto}
.vc-panel .vc-bar{fill:rgba(236,232,225,.35)}
.vc-panel polyline.vc-trend{fill:none;stroke:#ff4655;stroke-width:2}.vc-panel circle.vc-trend{fill:#ff4655}
`;

export function ensureStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  (doc.head ?? doc.documentElement).appendChild(style);
}
