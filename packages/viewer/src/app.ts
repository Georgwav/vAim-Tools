import { type MinimapTransform, type Outcome, WriteAck } from "@vaim-coach/contracts";
import { THEME_FULL_CSS } from "@vaim-coach/ui-theme";
import { FONTS_CSS } from "@vaim-coach/ui-theme/fonts";
import { TrackIndex } from "./interp.js";
import { keyAction } from "./keys.js";
import { fitTransform } from "./minimap.js";
import type { ViewerHost, ViewerPayload } from "./payload.js";
import { Playback } from "./playback.js";
import { drawMapBase, drawMapLive, drawPlayhead, drawTimelineBase, stageLayout, timelineLayout, timelineTime } from "./render.js";
import { buildScene, fmtTime, metricReadout, timelineEvents, type Scene } from "./scene.js";

export interface MountedViewer {
  playback: Playback;
  destroy(): void;
}

/**
 * Viewer window styles. Theme tokens/kit come from @vaim-coach/ui-theme; this adds the layout.
 * Motion: one-shot intro (top bar → stage wipe → rail → transport strip), hover/press feedback.
 * Nothing here animates while a clip plays: the only moving pixels are the two canvases.
 */
const CSS = `
html,body{margin:0;height:100%;background:#0f1923;overflow:hidden}
.vv{position:fixed;inset:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(280px,24vw,360px);grid-template-rows:56px minmax(0,1fr) 96px;background:var(--vc-navy);user-select:none}
.vv button{font-family:var(--vc-font)}
.vv svg{display:block;width:16px;height:16px;fill:currentColor}

.vv-top{grid-column:1/-1;position:relative;display:flex;align-items:center;gap:20px;padding:0 24px;background:var(--vc-ink);box-shadow:inset 0 -1px 0 var(--vc-line);--vc-a:vc-drop;--vc-dur:var(--vc-t-slow)}
.vv-brand{display:flex;align-items:center;gap:10px}
.vv-mark{width:22px;height:22px;color:var(--vc-coral)}
.vv-mark svg{width:22px;height:22px}
.vv-brand .vc-label{color:var(--vc-paper);letter-spacing:.32em}
.vv-sep{width:1px;height:22px;background:var(--vc-line-2)}
.vv-clipno{display:flex;align-items:baseline;gap:8px}
.vv-clipno b{font:700 22px/1 var(--vc-font);font-stretch:condensed;color:var(--vc-paper)}
.vv-clipno i{font:600 12px/1 var(--vc-font);font-style:normal;color:var(--vc-paper-faint);letter-spacing:.1em}
.vv-pips{display:flex;gap:4px}
.vv-pip{width:22px;height:6px;padding:0;border:0;cursor:pointer;background:var(--vc-line-2);clip-path:var(--vc-slant);transition:background-color var(--vc-t-fast) linear,transform var(--vc-t-fast) var(--vc-ease)}
.vv-pip:hover{background:var(--vc-paper-dim);transform:scaleY(1.5)}
.vv-pip[data-reviewed]{background:var(--vc-teal)}
.vv-pip[aria-current=true]{background:var(--vc-coral)}
.vv-meta{display:flex;align-items:center;gap:16px;min-width:0}
.vv-meta .vc-label{white-space:nowrap}
.vv-map{color:var(--vc-paper)!important}
.vv-flex{flex:1}
.vv-stamp{display:flex;align-items:baseline;gap:10px}
.vv-stamp b{font:700 18px/1 var(--vc-font);font-stretch:condensed;color:var(--vc-paper);min-width:62px;text-align:right}

.vv-stage{position:relative;min-width:0;min-height:0;padding:18px 14px 14px 24px;--vc-a:vc-wipe;--vc-dur:var(--vc-t-intro);--vc-d:120ms}
.vv-frame{position:relative;width:100%;height:100%;box-shadow:inset 0 0 0 1px var(--vc-line)}
.vv-frame canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.vv-c{position:absolute;width:14px;height:14px;border:0 solid var(--vc-gold);pointer-events:none}
.vv-c1{top:-1px;left:-1px;border-width:2px 0 0 2px}.vv-c2{top:-1px;right:-1px;border-width:2px 2px 0 0}
.vv-c3{bottom:-1px;right:-1px;border-width:0 2px 2px 0}.vv-c4{bottom:-1px;left:-1px;border-width:0 0 2px 2px}
.vv-stripes{position:absolute;top:10px;right:14px;width:72px;height:8px}
.vv-tag{position:absolute;top:10px;left:14px;display:flex;gap:10px;align-items:center}
.vv-legend{position:absolute;left:14px;bottom:12px;display:flex;flex-direction:column;gap:6px}
.vv-legend span{display:flex;align-items:center;gap:8px;font:600 10px/1 var(--vc-font);letter-spacing:.18em;text-transform:uppercase;color:var(--vc-paper-dim)}
.vv-legend i{width:8px;height:8px;border-radius:50%}
.vv-legend i.l{width:16px;height:0;border-radius:0;border-top:1.5px solid var(--vc-paper)}
.vv-legend i.d{width:16px;height:0;border-radius:0;border-top:1.5px dashed var(--vc-gold)}

.vv-rail{position:relative;min-height:0;display:flex;flex-direction:column;gap:0;padding:18px 24px 18px 22px;background:var(--vc-navy-2);box-shadow:inset 1px 0 0 var(--vc-line)}
.vv-sec{padding:16px 0;box-shadow:inset 0 -1px 0 var(--vc-line);--vc-a:vc-from-right;--vc-d:260ms}
.vv-sec:first-child{padding-top:4px}
.vv-sec:last-child{box-shadow:none}
.vv-sec .vc-label{display:flex;align-items:center;justify-content:space-between;gap:8px}
.vv-mname{margin:10px 0 2px;font:700 15px/1.1 var(--vc-font);letter-spacing:.06em;text-transform:uppercase;color:var(--vc-paper)}
.vv-big{display:flex;align-items:flex-end;gap:6px;margin-top:6px}
.vv-big b{font:700 76px/.82 var(--vc-font);font-stretch:condensed;letter-spacing:-.02em;color:var(--vc-paper)}
.vv-big u{text-decoration:none;font:700 24px/1 var(--vc-font);color:var(--vc-coral);padding-bottom:2px}
.vv-big .vc-chip{margin:0 0 4px auto;text-transform:none;letter-spacing:.08em}
.vv-stats{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px}
.vv-stat .vc-label{font-size:10px}
.vv-stat b{display:block;margin-top:6px;font:700 20px/1 var(--vc-font);font-stretch:condensed;text-transform:uppercase;color:var(--vc-paper);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vv-aim{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.vv-aim b{font:700 34px/1 var(--vc-font);font-stretch:condensed;color:var(--vc-paper)}
.vv-aim em{display:block;margin-top:4px;font:600 10px/1 var(--vc-font);font-style:normal;text-transform:uppercase;letter-spacing:.2em;color:var(--vc-gold)}
.vv-line{margin:10px 0 0;font:400 13px/1.45 var(--vc-font);color:var(--vc-paper-dim)}
.vv-review{display:flex;flex-direction:column;gap:10px;margin-top:auto}
.vv-note{width:100%;height:76px;resize:none;padding:10px 12px;border:0;outline:0;background:var(--vc-ink);color:var(--vc-paper);font:400 13px/1.4 var(--vc-font);box-shadow:inset 0 0 0 1px var(--vc-line);transition:box-shadow var(--vc-t-fast) linear}
.vv-note::placeholder{color:var(--vc-paper-faint)}
.vv-note:focus{box-shadow:inset 0 0 0 1px var(--vc-gold)}
.vv-msg{min-height:14px;font:600 10px/1.3 var(--vc-font);letter-spacing:.16em;text-transform:uppercase;color:var(--vc-paper-faint)}
.vv-msg[data-tone=ok]{color:var(--vc-teal)}.vv-msg[data-tone=err]{color:var(--vc-coral)}
.vv-keys{position:absolute;right:14px;bottom:12px;display:flex;flex-direction:column;align-items:flex-end;gap:6px;font:600 10px/1 var(--vc-font);letter-spacing:.12em;text-transform:uppercase;color:var(--vc-paper-faint)}
.vv-keys>span{display:flex;gap:4px;align-items:center}.vv-keys>span::after{content:attr(data-t);min-width:40px;text-align:right}

.vv-transport{grid-column:1/-1;position:relative;display:grid;grid-template-columns:auto auto minmax(0,1fr) auto auto;align-items:center;gap:22px;padding:0 24px;background:var(--vc-ink);box-shadow:inset 0 1px 0 var(--vc-line)}
.vv-strip{position:absolute;left:0;right:0;top:0;height:2px;background:linear-gradient(90deg,var(--vc-coral),var(--vc-coral) 18%,rgba(255,70,85,.25) 55%,transparent 85%);--vc-a:vc-grow-x;--vc-dur:var(--vc-t-intro);--vc-d:300ms;transform-origin:left center}
.vv-tin{--vc-a:vc-fade;--vc-d:620ms}
.vv-ctl{display:flex;align-items:center;gap:6px}
.vv-ctl .vc-btn{padding:0;width:40px;min-height:36px}
.vv-ctl .vv-play{width:58px;min-height:46px}
.vv-ctl .vv-play svg{width:18px;height:18px}
.vv-time{display:flex;align-items:baseline;gap:6px;min-width:120px}
.vv-time b{font:700 26px/1 var(--vc-font);font-stretch:condensed;color:var(--vc-paper)}
.vv-time i{font:600 13px/1 var(--vc-font);font-style:normal;color:var(--vc-paper-faint)}
.vv-tl{position:relative;height:52px;cursor:pointer;touch-action:none}
.vv-tl canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.vv-hover{position:absolute;top:4px;bottom:4px;left:0;width:1px;background:var(--vc-paper-dim);opacity:0;pointer-events:none;transition:opacity var(--vc-t-fast) linear}
.vv-tl:hover .vv-hover{opacity:1}
.vv-seg{position:relative;display:flex;box-shadow:inset 0 0 0 1px var(--vc-line-2);clip-path:var(--vc-chamfer-sm)}
.vv-seg button{position:relative;z-index:1;min-width:50px;height:34px;padding:0 10px;border:0;background:transparent;cursor:pointer;font:700 11px/1 var(--vc-font);letter-spacing:.12em;color:var(--vc-paper-dim);transition:color var(--vc-t) var(--vc-ease)}
.vv-seg button:hover{color:var(--vc-paper)}
.vv-seg button[aria-pressed=true]{color:var(--vc-navy)}
.vv-seg-ind{position:absolute;top:0;bottom:0;left:0;background:var(--vc-paper);transition:transform var(--vc-t) var(--vc-ease)}
.vv-loop{gap:8px!important;padding:0 14px!important}
.vv-loop svg{transition:transform var(--vc-t) var(--vc-ease)}
.vv-loop[aria-pressed=true]{color:var(--vc-gold);box-shadow:inset 0 0 0 1px var(--vc-gold)}
.vv-loop[aria-pressed=true] svg{transform:rotate(180deg)}
.vv-loop[aria-pressed=true]:hover{color:var(--vc-navy)}
@media (max-width:980px){.vv{grid-template-columns:minmax(0,1fr) 260px}.vv-time{min-width:0}.vv-time i{display:none}.vv-stamp{display:none}}
`;

const ICON = {
  mark: '<svg viewBox="0 0 24 24"><path d="M2 3h4l7 12-2 4zM14 15l8-12h-4l-6 9z"/></svg>',
  play: '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z"/></svg>',
  pause: '<svg viewBox="0 0 16 16"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>',
  prev: '<svg viewBox="0 0 16 16"><path d="M3 3h2v10H3zM13 3v10L6 8z"/></svg>',
  next: '<svg viewBox="0 0 16 16"><path d="M11 3h2v10h-2zM3 3v10l7-5z"/></svg>',
  loop: '<svg viewBox="0 0 16 16"><path d="M3 8a5 5 0 0 1 8.5-3.5L10 6h4.5V1.5L12.9 3.1A6.5 6.5 0 0 0 1.5 8zM13 8a5 5 0 0 1-8.5 3.5L6 10H1.5v4.5l1.6-1.6A6.5 6.5 0 0 0 14.5 8z"/></svg>',
} as const;

const OUTCOME_CHIP: Record<Outcome, string> = { won: "vc-chip vc-chip-teal", lost: "vc-chip vc-chip-coral", traded: "vc-chip vc-chip-gold", disengaged: "vc-chip" };

/** Browser entry: builds the viewer DOM inside `root` and runs the clock. */
export function mountViewer(root: HTMLElement, payload: ViewerPayload, host: ViewerHost): MountedViewer {
  const doc = root.ownerDocument;
  const win = doc.defaultView ?? globalThis;
  const pb = new Playback(payload.clips, { speeds: payload.speeds, startClipId: payload.startClipId });
  const review = new Map(Object.entries(payload.review));
  const indexes = new Map<number, TrackIndex>();
  const indexOf = (i: number) => {
    let idx = indexes.get(i);
    if (!idx) {
      const c = payload.clips[i];
      if (!c) throw new Error("clip out of range");
      indexes.set(i, (idx = new TrackIndex(c.track, c.rays)));
    }
    return idx;
  };
  const maps = new Map(payload.minimaps.map((m) => [m.mapId, m]));
  const fitted = new Map<number, MinimapTransform>();
  const transformOf = (i: number): MinimapTransform => {
    const c = payload.clips[i];
    const known = c?.track.map ? maps.get(c.track.map) : undefined;
    if (known) return known;
    let f = fitted.get(i);
    if (!f) fitted.set(i, (f = fitTransform(c?.track.samples ?? [])));
    return f;
  };
  const images = new Map<string, HTMLImageElement>();
  const imageOf = (m: MinimapTransform): HTMLImageElement | null => {
    if (!m.imageUrl) return null;
    let img = images.get(m.imageUrl);
    if (!img) {
      img = new Image();
      img.src = m.imageUrl;
      images.set(m.imageUrl, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  };
  const eventsOf = new Map<number, ReturnType<typeof timelineEvents>>();

  // ── DOM ────────────────────────────────────────────────────────────────
  const style = doc.createElement("style");
  style.textContent = FONTS_CSS + THEME_FULL_CSS + CSS;
  const wrap = div("vc-root vv");

  const top = div("vv-top vc-anim");
  const mark = div("vv-mark");
  mark.innerHTML = ICON.mark;
  const brand = div("vv-brand");
  brand.append(mark, span("vc-label", "Coach"));
  const clipNo = el("b");
  const clipOf = el("i");
  const clipBox = div("vv-clipno");
  clipBox.append(span("vc-label", "Clip"), clipNo, clipOf);
  const pips = div("vv-pips");
  const pipBtns = payload.clips.map((c, i) => {
    const b = el("button", { type: "button", className: "vv-pip", title: `Clip ${i + 1}: ${c.clip.line}` });
    b.addEventListener("click", () => {
      pb.jumpTo(c.clip.id);
      syncControls();
    });
    return b;
  });
  pips.append(...pipBtns);
  const mapName = span("vc-label vv-map");
  const roundLbl = span("vc-label");
  const outcomeChip = span("vc-chip");
  const meta = div("vv-meta");
  meta.append(mapName, roundLbl, outcomeChip);
  const stampV = el("b");
  const stamp = div("vv-stamp");
  stamp.append(span("vc-label", "Replay"), stampV);
  top.append(brand, div("vv-sep"), clipBox, ...(payload.clips.length > 1 ? [pips] : []), div("vv-sep"), meta, div("vv-flex"), stamp);

  const stage = div("vv-stage vc-anim");
  const frameEl = div("vv-frame");
  const canvas = el("canvas");
  const tag = div("vv-tag");
  const liveChip = span("vc-chip vc-chip-coral", "Live");
  tag.append(span("vc-label vc-label-gold", "Minimap · 2D"), liveChip);
  const legend = div("vv-legend");
  for (const [cls, color, text] of [["", "var(--vc-teal)", "You"], ["", "#2a9d83", "Ally"], ["", "var(--vc-coral)", "Enemy"], ["l", "", "Aim"], ["d", "", "Head"]] as const) {
    const i = el("i");
    if (cls) i.className = cls;
    if (color) i.style.background = color;
    const s = el("span");
    s.append(i, text);
    legend.append(s);
  }
  frameEl.append(canvas, div("vv-c vv-c1"), div("vv-c vv-c2"), div("vv-c vv-c3"), div("vv-c vv-c4"), div("vv-stripes vc-stripes"), tag, legend);
  stage.append(frameEl);

  const rail = div("vv-rail vc-scroll");
  const secMetric = sec(0);
  const mName = el("h2", { className: "vv-mname" });
  const bigV = el("b");
  const bigU = el("u");
  const zChip = span("vc-chip vc-chip-gold");
  const big = div("vv-big");
  big.append(bigV, bigU, zChip);
  secMetric.append(labelRow("Dominant weakness"), mName, big);
  const secStats = sec(1);
  const stats = div("vv-stats");
  const [enemyV, weaponV, roundTV, resultV] = ["Enemy", "Weapon", "Round time", "Result"].map((t) => {
    const s = div("vv-stat");
    const b = el("b");
    s.append(span("vc-label", t), b);
    stats.append(s);
    return b;
  }) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  secStats.append(stats);
  const secAim = sec(2);
  const aim = div("vv-aim");
  const [yawV, yawD, pitchV, pitchD] = [0, 1].flatMap(() => {
    const cell = el("div");
    const b = el("b");
    const e = el("em");
    cell.append(b, e);
    aim.append(cell);
    return [b, e];
  }) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  secAim.append(labelRow("Crosshair vs head"), spacer(10), aim);
  const secLine = sec(3);
  const lineP = el("p", { className: "vv-line" });
  secLine.append(labelRow("Read"), lineP);
  const secReview = sec(4);
  secReview.classList.add("vv-review");
  const reviewChip = span("vc-chip");
  const reviewHead = labelRow("Review");
  reviewHead.append(reviewChip);
  const note = el("textarea", { className: "vv-note vc-scroll", placeholder: "Note for this clip (optional)", maxLength: 2000 });
  const bReview = el("button", { type: "button", className: "vc-btn vc-btn-primary vc-btn-wide", textContent: "Mark reviewed", title: "Mark this clip reviewed" });
  const msg = span("vv-msg");
  const keys = div("vv-keys");
  for (const [k, t] of [["J", "K"], ["Space"], ["L"], ["1", "2", "3"], ["←", "→"]].map((ks, i) => [ks, ["Clip", "Play", "Loop", "Speed", "±1 s"][i] as string] as const)) {
    const s = el("span");
    for (const kk of k) s.append(span("vc-kbd", kk));
    s.dataset.t = t;
    keys.append(s);
  }
  secReview.append(reviewHead, note, bReview, msg);
  frameEl.append(keys);
  rail.append(secMetric, secStats, secAim, secLine, secReview);

  const transport = div("vv-transport");
  const strip = div("vv-strip vc-anim");
  const ctl = div("vv-ctl vc-anim vv-tin");
  const bPrev = iconBtn("vc-btn vc-btn-ghost", ICON.prev, "Previous clip (J)");
  const bPlay = iconBtn("vc-btn vc-btn-primary vv-play", ICON.pause, "Play / pause (Space)");
  const bNext = iconBtn("vc-btn vc-btn-ghost", ICON.next, "Next clip (K)");
  ctl.append(bPrev, bPlay, bNext);
  const timeCur = el("b");
  const timeTot = el("i");
  const timeBox = div("vv-time vc-anim vv-tin");
  timeBox.append(timeCur, timeTot);
  const tlBox = div("vv-tl vc-anim vv-tin");
  const tlCanvas = el("canvas");
  const hover = div("vv-hover");
  tlBox.append(tlCanvas, hover);
  const seg = div("vv-seg vc-anim vv-tin");
  const segInd = div("vv-seg-ind");
  segInd.style.width = `${100 / pb.speeds.length}%`;
  const speedBtns = pb.speeds.map((s, i) => el("button", { type: "button", textContent: `${s}×`, title: `Speed ${s}× (${i + 1})` }));
  seg.append(segInd, ...speedBtns);
  const bLoop = iconBtn("vc-btn vc-btn-ghost vv-loop vc-anim vv-tin", ICON.loop, "Loop the clip (L)");
  bLoop.append("Loop");
  transport.append(strip, ctl, timeBox, tlBox, seg, bLoop);

  wrap.append(top, stage, rail, transport);
  root.append(style, wrap);

  // ── State → DOM ────────────────────────────────────────────────────────
  let shownClip = -1;
  let shownPlaying: boolean | null = null;
  let busy = false;
  const setReviewState = (reviewed: boolean) => {
    reviewChip.className = reviewed ? "vc-chip vc-chip-teal" : "vc-chip";
    reviewChip.textContent = reviewed ? "Reviewed" : "Open";
    pipBtns[pb.clipIndex]?.toggleAttribute("data-reviewed", reviewed);
  };
  const say = (text: string, tone: "ok" | "err" | "" = "") => {
    msg.textContent = text;
    if (tone) msg.dataset.tone = tone;
    else delete msg.dataset.tone;
  };
  pipBtns.forEach((b, i) => b.toggleAttribute("data-reviewed", review.get(payload.clips[i]?.clip.id ?? "")?.status === "reviewed"));

  const syncControls = () => {
    if (shownPlaying !== pb.playing) {
      shownPlaying = pb.playing;
      bPlay.innerHTML = pb.playing ? ICON.pause : ICON.play;
      bPlay.setAttribute("aria-label", pb.playing ? "Pause" : "Play");
    }
    bLoop.setAttribute("aria-pressed", String(pb.loop));
    const si = pb.speeds.indexOf(pb.speed);
    speedBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i === si)));
    segInd.style.transform = `translateX(${Math.max(0, si) * 100}%)`;
    bPrev.disabled = pb.clipIndex === 0;
    bNext.disabled = pb.clipIndex === pb.clips.length - 1;
    if (shownClip !== pb.clipIndex) {
      const first = shownClip < 0;
      shownClip = pb.clipIndex;
      showClip(first);
    }
  };
  const showClip = (first: boolean) => {
    const ct = pb.clip;
    const c = ct.clip;
    const n = pb.clips.length;
    clipNo.textContent = String(pb.clipIndex + 1).padStart(2, "0");
    clipOf.textContent = `/ ${String(n).padStart(2, "0")}`;
    pipBtns.forEach((b, i) => b.setAttribute("aria-current", String(i === pb.clipIndex)));
    mapName.textContent = ct.track.map ?? "Unknown map";
    roundLbl.textContent = `Round ${c.round + 1}`;
    outcomeChip.className = OUTCOME_CHIP[c.outcome];
    outcomeChip.textContent = c.outcome;
    const m = metricReadout(c.dominant, c.value, c.z);
    mName.textContent = m.label;
    bigV.textContent = m.value;
    bigU.textContent = m.unit;
    zChip.textContent = m.z;
    zChip.title = "Distance from your own baseline";
    enemyV.textContent = c.enemy_agent ?? "Unknown";
    weaponV.textContent = c.weapon ?? "—";
    roundTV.textContent = c.t_round;
    resultV.textContent = c.outcome;
    lineP.textContent = c.line;
    timeTot.textContent = `/ ${fmtTime(ct.track.durationMs)}`;
    const r = review.get(c.id);
    note.value = r?.note ?? "";
    setReviewState(r?.status === "reviewed");
    say(`Clip ${pb.clipIndex + 1} of ${n}`);
    if (!first) for (const e of [bigV, mName, stats, lineP]) settle(e);
  };

  const act = (a: ReturnType<typeof keyAction>) => {
    if (!a) return;
    if (a.kind === "prev") pb.prev();
    else if (a.kind === "next") pb.next();
    else if (a.kind === "toggle") pb.toggle();
    else if (a.kind === "loop") pb.toggleLoop();
    else if (a.kind === "speed") {
      const s = pb.speeds[a.index];
      if (s !== undefined) pb.setSpeed(s);
    } else pb.seek(pb.t + a.deltaMs);
    syncControls();
  };
  bPrev.addEventListener("click", () => act({ kind: "prev" }));
  bNext.addEventListener("click", () => act({ kind: "next" }));
  bPlay.addEventListener("click", () => act({ kind: "toggle" }));
  bLoop.addEventListener("click", () => act({ kind: "loop" }));
  speedBtns.forEach((b, i) => b.addEventListener("click", () => act({ kind: "speed", index: i })));
  bReview.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    bReview.disabled = true;
    const clipId = pb.clip.clip.id;
    const idx = pb.clipIndex;
    try {
      const ack = WriteAck.parse(await host.markReviewed({ clipId, note: note.value.slice(0, 2000) }));
      review.set(clipId, { status: "reviewed", note: note.value || null });
      pipBtns[idx]?.toggleAttribute("data-reviewed", true);
      if (pb.clip.clip.id === clipId) {
        setReviewState(true);
        say(ack.status === "queued" ? "Saved, applies on next start" : "Reviewed", "ok");
      }
    } catch (e) {
      say(`Could not save: ${e instanceof Error ? e.message : String(e)}`, "err");
    } finally {
      busy = false;
      bReview.disabled = false;
    }
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.target === note) return;
    const a = keyAction(e.key);
    if (a) {
      e.preventDefault();
      act(a);
    }
  };
  doc.addEventListener("keydown", onKey);

  // Timeline: click or drag to seek; a hairline follows the pointer.
  let scrubbing = false;
  const seekAt = (clientX: number) => {
    if (!lastScene) return;
    const r = tlCanvas.getBoundingClientRect();
    pb.seek(timelineTime(timelineLayout(r.width, r.height), lastScene, clientX - r.left));
    syncControls();
  };
  tlBox.addEventListener("pointerdown", (e) => {
    scrubbing = true;
    tlBox.setPointerCapture(e.pointerId);
    seekAt(e.clientX);
  });
  tlBox.addEventListener("pointermove", (e) => {
    const r = tlBox.getBoundingClientRect();
    hover.style.transform = `translateX(${Math.round(e.clientX - r.left)}px)`;
    if (scrubbing) seekAt(e.clientX);
  });
  const endScrub = () => (scrubbing = false);
  tlBox.addEventListener("pointerup", endScrub);
  tlBox.addEventListener("pointercancel", endScrub);

  // ── Canvases: static layers cached offscreen, redrawn only when something changed ──
  const stageC = surface(canvas);
  const tlC = surface(tlCanvas);
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      const s = e.target === canvas ? stageC : tlC;
      s.w = e.contentRect.width;
      s.h = e.contentRect.height;
    }
  });
  ro.observe(canvas);
  ro.observe(tlCanvas);

  let lastScene: Scene | null = null;
  let lastKey = "";
  let raf = 0;
  let last = performance.now();
  const shown = { time: "", stamp: "", yaw: "", pitch: "", live: true };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    pb.advance(Math.min(100, now - last));
    last = now;
    if (shownPlaying !== pb.playing) syncControls();
    const dpr = win.devicePixelRatio || 1;
    const i = pb.clipIndex;
    const tf = transformOf(i);
    const img = imageOf(tf);
    const key = `${i}|${pb.t}|${stageC.w}x${stageC.h}|${tlC.w}x${tlC.h}|${dpr}|${img ? 1 : 0}`;
    if (key === lastKey) return; // paused and unchanged: no work at all
    lastKey = key;
    const scene = buildScene(pb.clip, indexOf(i), pb.t, tf, { coneHalfAngleDeg: payload.coneHalfAngleDeg });
    lastScene = scene;

    if (fit(stageC, dpr)) {
      const l = stageLayout(stageC.w, stageC.h);
      const baseKey = `${tf.mapId}|${img ? 1 : 0}|${stageC.cw}x${stageC.ch}`;
      paintBase(stageC, baseKey, dpr, (b) => drawMapBase(b, l, img));
      stageC.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMapLive(stageC.ctx, scene, l);
    }
    if (fit(tlC, dpr)) {
      const l = timelineLayout(tlC.w, tlC.h);
      let ev = eventsOf.get(i);
      if (!ev) eventsOf.set(i, (ev = timelineEvents(pb.clip.track)));
      const events = ev;
      paintBase(tlC, `${i}|${tlC.cw}x${tlC.ch}`, dpr, (b) => drawTimelineBase(b, scene, l, events));
      tlC.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPlayhead(tlC.ctx, scene, l);
    }

    setText(timeCur, "time", fmtTime(scene.t, 1));
    setText(stampV, "stamp", fmtTime(scene.replayT, 1));
    const ray = scene.rays;
    setText(yawV, "yaw", ray ? `${Math.abs(ray.yawErr).toFixed(0)}°` : "—");
    setText(pitchV, "pitch", ray ? `${Math.abs(ray.pitchErr).toFixed(0)}°` : "—");
    yawD.textContent = ray ? (ray.yawErr > 0 ? "Left" : "Right") : "Yaw";
    pitchD.textContent = ray ? (ray.pitchErr > 0 ? "Low" : "High") : "Pitch";
    if (shown.live !== pb.playing) {
      shown.live = pb.playing;
      liveChip.textContent = pb.playing ? "Live" : "Paused";
      liveChip.className = pb.playing ? "vc-chip vc-chip-coral" : "vc-chip";
    }
  };
  syncControls();
  raf = requestAnimationFrame(frame);

  return {
    playback: pb,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      doc.removeEventListener("keydown", onKey);
      style.remove();
      wrap.remove();
    },
  };

  // ── helpers ────────────────────────────────────────────────────────────
  interface Surface {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    base: HTMLCanvasElement;
    baseCtx: CanvasRenderingContext2D;
    baseKey: string;
    w: number;
    h: number;
    cw: number;
    ch: number;
  }
  function surface(c: HTMLCanvasElement): Surface {
    const base = doc.createElement("canvas");
    const ctx = c.getContext("2d");
    const baseCtx = base.getContext("2d");
    if (!ctx || !baseCtx) throw new Error("Canvas 2D is not available");
    return { canvas: c, ctx, base, baseCtx, baseKey: "", w: c.clientWidth, h: c.clientHeight, cw: 0, ch: 0 };
  }
  /** Sizes the backing store to the element; false when there is nothing to draw. */
  function fit(s: Surface, dpr: number): boolean {
    if (s.w <= 0 || s.h <= 0) return false;
    const cw = Math.round(s.w * dpr);
    const ch = Math.round(s.h * dpr);
    if (s.cw !== cw || s.ch !== ch) {
      s.canvas.width = s.base.width = s.cw = cw;
      s.canvas.height = s.base.height = s.ch = ch;
      s.baseKey = "";
    }
    return true;
  }
  /** Repaints the cached static layer when its key changes, then blits it. */
  function paintBase(s: Surface, key: string, dpr: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    if (s.baseKey !== key) {
      s.baseKey = key;
      s.baseCtx.setTransform(1, 0, 0, 1, 0, 0);
      s.baseCtx.clearRect(0, 0, s.cw, s.ch);
      s.baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(s.baseCtx);
    }
    s.ctx.setTransform(1, 0, 0, 1, 0, 0);
    s.ctx.clearRect(0, 0, s.cw, s.ch);
    s.ctx.drawImage(s.base, 0, 0);
  }
  function setText(e: HTMLElement, k: "time" | "stamp" | "yaw" | "pitch", v: string): void {
    if (shown[k] === v) return;
    shown[k] = v;
    e.textContent = v;
  }
  /** Small settle on clip change (user action, never during playback). Skipped when motion is reduced/off. */
  function settle(e: HTMLElement): void {
    const m = doc.documentElement.dataset.vcMotion;
    if (m === "off" || m === "reduced" || win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    e.animate?.([{ opacity: 0, transform: "translate3d(0,8px,0)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.16,1,.3,1)" });
  }
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] {
    return Object.assign(doc.createElement(tag), props);
  }
  function div(className: string): HTMLDivElement {
    return el("div", { className });
  }
  function span(className: string, text = ""): HTMLSpanElement {
    return el("span", { className, textContent: text });
  }
  function spacer(h: number): HTMLDivElement {
    const d = el("div");
    d.style.height = `${h}px`;
    return d;
  }
  function sec(i: number): HTMLElement {
    const s = el("section", { className: "vv-sec vc-anim" });
    s.style.setProperty("--vc-i", String(i));
    return s;
  }
  function labelRow(text: string): HTMLDivElement {
    const d = div("vc-label");
    d.append(span("", text));
    return d;
  }
  function iconBtn(className: string, svg: string, title: string): HTMLButtonElement {
    const b = el("button", { type: "button", className, title });
    b.setAttribute("aria-label", title);
    b.innerHTML = svg;
    return b;
  }
}
