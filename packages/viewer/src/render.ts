import { errorText, type Scene } from "./scene.js";
import type { MapPoint } from "./minimap.js";

/** The subset of CanvasRenderingContext2D the viewer uses (tests pass a recorder). */
export type Ctx2D = Pick<
  CanvasRenderingContext2D,
  | "save"
  | "restore"
  | "clearRect"
  | "fillRect"
  | "strokeRect"
  | "beginPath"
  | "closePath"
  | "moveTo"
  | "lineTo"
  | "arc"
  | "fill"
  | "stroke"
  | "fillText"
  | "drawImage"
  | "setLineDash"
  | "rect"
  | "clip"
> & {
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
};

export const COLORS = {
  bg: "#101216",
  mapBg: "#181b21",
  me: "#4cc38a",
  ally: "#5b9bd5",
  enemy: "#e5864d",
  cone: "rgba(76,195,138,0.16)",
  aimRay: "#f2f2f2",
  headRay: "#e5484d",
  tick: "#7a808c",
  /** Top-3 clips on the timeline (§8: "top 3 in red"). */
  top: "#e5484d",
  loop: "rgba(255,255,255,0.08)",
  playhead: "#ffffff",
  text: "#d8dbe0",
  dim: "#7a808c",
} as const;

export const TIMELINE_H = 44;

export interface Layout {
  width: number;
  height: number;
  /** Map square: origin + side, px. */
  map: { x: number; y: number; size: number };
  timeline: { x: number; y: number; w: number; h: number };
}

export function layout(width: number, height: number): Layout {
  const size = Math.max(10, Math.min(width, height - TIMELINE_H - 28));
  return {
    width,
    height,
    map: { x: (width - size) / 2, y: 24, size },
    timeline: { x: 12, y: height - TIMELINE_H, w: width - 24, h: TIMELINE_H - 8 },
  };
}

/** Timeline x (px) → round time (ms). Used for click-to-seek. */
export function timelineTime(l: Layout, scene: Scene, px: number): number {
  const f = (px - l.timeline.x) / l.timeline.w;
  return Math.min(1, Math.max(0, f)) * scene.timeline.durationMs;
}

export function drawScene(ctx: Ctx2D, scene: Scene, l: Layout, image: CanvasImageSource | null = null): void {
  const P = (p: MapPoint) => [l.map.x + p.x * l.map.size, l.map.y + p.y * l.map.size] as const;
  ctx.save();
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, l.width, l.height);
  ctx.fillStyle = COLORS.mapBg;
  ctx.fillRect(l.map.x, l.map.y, l.map.size, l.map.size);
  if (image) ctx.drawImage(image, l.map.x, l.map.y, l.map.size, l.map.size);

  // Header: clip line + round/replay stamp.
  ctx.font = "13px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.text;
  ctx.fillText(scene.line, 12, 12);
  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(scene.stamp, l.width - 12, 12);

  // Everything on the map stays inside the map square.
  ctx.save();
  ctx.beginPath();
  ctx.rect(l.map.x, l.map.y, l.map.size, l.map.size);
  ctx.clip();

  if (scene.cone && scene.cone.length > 2) {
    ctx.fillStyle = COLORS.cone;
    ctx.beginPath();
    scene.cone.forEach((p, i) => (i === 0 ? ctx.moveTo(...P(p)) : ctx.lineTo(...P(p))));
    ctx.closePath();
    ctx.fill();
  }

  if (scene.rays) {
    const { eye, aim, head } = scene.rays;
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.headRay;
    ctx.setLineDash([6, 4]);
    line(ctx, P(eye), P(head));
    ctx.setLineDash([]);
    ctx.strokeStyle = COLORS.aimRay;
    line(ctx, P(eye), P(aim));
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.text;
    const [hx, hy] = P(head);
    ctx.fillText(errorText(scene.rays.yawErr, scene.rays.pitchErr), hx + 10, hy - 12);
  }

  for (const e of scene.events) {
    ctx.globalAlpha = Math.max(0.15, 1 - e.age / 400);
    ctx.strokeStyle = e.kind === "kill" ? COLORS.headRay : COLORS.aimRay;
    ctx.lineWidth = e.kind === "shot" ? 1 : 2;
    const [x, y] = P(e);
    ctx.beginPath();
    ctx.arc(x, y, e.kind === "shot" ? 9 : 13, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const d of scene.dots) {
    const [x, y] = P(d);
    const color = d.isMe ? COLORS.me : d.team === "ally" ? COLORS.ally : COLORS.enemy;
    if (!d.alive) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      line(ctx, [x - 4, y - 4], [x + 4, y + 4]);
      line(ctx, [x - 4, y + 4], [x + 4, y - 4]);
      continue;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, d.isMe || d.target ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (d.target) {
      ctx.strokeStyle = COLORS.headRay;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (d.agent && (d.isMe || d.target)) {
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = "left";
      ctx.fillText(d.agent, x + 10, y + 1);
    }
  }
  ctx.restore();

  drawTimeline(ctx, scene, l);
  ctx.restore();
}

function drawTimeline(ctx: Ctx2D, scene: Scene, l: Layout): void {
  const { x, y, w, h } = l.timeline;
  const tl = scene.timeline;
  const X = (t: number) => x + (tl.durationMs > 0 ? (t / tl.durationMs) * w : 0);
  ctx.fillStyle = COLORS.mapBg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = COLORS.loop;
  ctx.fillRect(X(tl.loop.fromT), y, Math.max(1, X(tl.loop.toT) - X(tl.loop.fromT)), h);
  for (const k of tl.ticks) {
    ctx.fillStyle = k.top ? COLORS.top : COLORS.tick;
    const tw = Math.max(2, X(k.endT) - X(k.t));
    const th = k.current ? h : k.top ? h * 0.7 : h * 0.45;
    ctx.fillRect(X(k.t), y + h - th, tw, th);
  }
  ctx.strokeStyle = COLORS.playhead;
  ctx.lineWidth = 2;
  line(ctx, [X(tl.playhead), y - 3], [X(tl.playhead), y + h + 3]);
}

function line(ctx: Ctx2D, a: readonly [number, number], b: readonly [number, number]): void {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}
