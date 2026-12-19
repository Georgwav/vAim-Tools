import { type MinimapTransform, WriteAck } from "@vaim-coach/contracts";
import { TrackIndex } from "./interp.js";
import { keyAction } from "./keys.js";
import { fitTransform } from "./minimap.js";
import type { ViewerHost, ViewerPayload } from "./payload.js";
import { Playback } from "./playback.js";
import { drawScene, layout, timelineTime } from "./render.js";
import { buildScene, type Scene } from "./scene.js";

export interface MountedViewer {
  playback: Playback;
  destroy(): void;
}

const CSS = `
html,body{margin:0;height:100%;background:#101216;color:#d8dbe0;font:13px system-ui,sans-serif}
.vc{display:flex;flex-direction:column;height:100%}
.vc canvas{flex:1;min-height:0;width:100%;display:block;cursor:pointer}
.vc .bar{display:flex;gap:6px;align-items:center;padding:8px 12px;border-top:1px solid #23262d;flex-wrap:wrap}
.vc button{background:#23262d;color:inherit;border:1px solid #33373f;border-radius:4px;padding:4px 10px;font:inherit;cursor:pointer}
.vc button[aria-pressed=true]{background:#3a3f49;border-color:#5b616c}
.vc textarea{flex:1;min-width:200px;height:30px;background:#181b21;color:inherit;border:1px solid #33373f;border-radius:4px;padding:4px 6px;font:inherit;resize:vertical}
.vc .sep{flex:0 0 12px}.vc .msg{color:#7a808c}
`;

/** Browser entry: builds the viewer DOM inside `root` and runs the clock. */
export function mountViewer(root: HTMLElement, payload: ViewerPayload, host: ViewerHost): MountedViewer {
  const doc = root.ownerDocument;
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

  const style = doc.createElement("style");
  style.textContent = CSS;
  const wrap = el("div", { className: "vc" });
  const canvas = el("canvas");
  const bar = el("div", { className: "bar" });
  const bPrev = button("◀ J", "Previous clip (J)");
  const bPlay = button("Pause", "Play / pause (Space)");
  const bNext = button("K ▶", "Next clip (K)");
  const bLoop = button("Loop", "Loop the clip (L)");
  const speedBtns = pb.speeds.map((s, i) => button(`${s}×`, `Speed ${s}× (${i + 1})`));
  const note = el("textarea", { placeholder: "Note for this clip (optional)" });
  const bReview = button("Mark reviewed", "Mark this clip reviewed");
  const msg = el("span", { className: "msg" });
  bar.append(bPrev, bPlay, bNext, bLoop, el("span", { className: "sep" }), ...speedBtns, el("span", { className: "sep" }), note, bReview, msg);
  wrap.append(canvas, bar);
  root.append(style, wrap);
  const ctx = canvas.getContext("2d");

  let shownClip = -1;
  let lastScene: Scene | null = null;
  let busy = false;
  const syncControls = () => {
    bPlay.textContent = pb.playing ? "Pause" : "Play";
    bLoop.setAttribute("aria-pressed", String(pb.loop));
    speedBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(pb.speeds[i] === pb.speed)));
    bPrev.disabled = pb.clipIndex === 0;
    bNext.disabled = pb.clipIndex === pb.clips.length - 1;
    if (shownClip !== pb.clipIndex) {
      shownClip = pb.clipIndex;
      const r = review.get(pb.clip.clip.id);
      note.value = r?.note ?? "";
      msg.textContent = r?.status === "reviewed" ? "Reviewed" : `Clip ${pb.clipIndex + 1} of ${pb.clips.length}`;
    }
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
  bPrev.onclick = () => act({ kind: "prev" });
  bNext.onclick = () => act({ kind: "next" });
  bPlay.onclick = () => act({ kind: "toggle" });
  bLoop.onclick = () => act({ kind: "loop" });
  speedBtns.forEach((b, i) => (b.onclick = () => act({ kind: "speed", index: i })));
  bReview.onclick = async () => {
    if (busy) return;
    busy = true;
    bReview.disabled = true;
    const clipId = pb.clip.clip.id;
    try {
      const ack = WriteAck.parse(await host.markReviewed({ clipId, note: note.value.slice(0, 2000) }));
      review.set(clipId, { status: "reviewed", note: note.value || null });
      if (pb.clip.clip.id === clipId) msg.textContent = ack.status === "queued" ? "Saved, applies on next start" : "Reviewed";
    } catch (e) {
      msg.textContent = `Could not save: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      busy = false;
      bReview.disabled = false;
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target === note) return;
    const a = keyAction(e.key);
    if (a) {
      e.preventDefault();
      act(a);
    }
  };
  doc.addEventListener("keydown", onKey);
  canvas.addEventListener("click", (e) => {
    if (!lastScene) return;
    const r = canvas.getBoundingClientRect();
    const l = layout(r.width, r.height);
    const y = e.clientY - r.top;
    if (y >= l.timeline.y - 6) {
      pb.seek(timelineTime(l, lastScene, e.clientX - r.left));
      syncControls();
    }
  });

  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    pb.advance(Math.min(100, now - last));
    last = now;
    const dpr = globalThis.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    if (ctx && w > 0 && h > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const i = pb.clipIndex;
      const tf = transformOf(i);
      lastScene = buildScene(pb.clip, indexOf(i), pb.t, tf, { coneHalfAngleDeg: payload.coneHalfAngleDeg });
      drawScene(ctx, lastScene, layout(w, h), imageOf(tf));
    }
    if (!pb.playing) syncControls();
    raf = requestAnimationFrame(frame);
  };
  syncControls();
  raf = requestAnimationFrame(frame);

  return {
    playback: pb,
    destroy() {
      cancelAnimationFrame(raf);
      doc.removeEventListener("keydown", onKey);
      style.remove();
      wrap.remove();
    },
  };

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] {
    return Object.assign(doc.createElement(tag), props);
  }
  function button(text: string, title: string): HTMLButtonElement {
    return el("button", { textContent: text, title, type: "button" });
  }
}
