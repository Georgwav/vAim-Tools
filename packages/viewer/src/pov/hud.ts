import type { Crosshair } from "@vaim-coach/contracts";

export interface HudState {
  /** Empty outside a marked moment. */
  line: string;
  dead: boolean;
  hurt: boolean;
  hit: "damage" | "kill" | null;
  /** Enemy head on the picture (px from its top left) while the clip is stopped at first sight. */
  head: { x: number; y: number; front: boolean; yaw: number; pitch: number } | null;
  frozen: boolean;
  enemy: string;
  debuff: { kind: "blind" | "concuss"; from: number; to: number } | null;
  t: number;
}

type Rect = { rect: [number, number, number, number]; opacity: number };

/** [x, y, w, h] in crosshair pixels around the centre. */
export function crosshairRects(c: Crosshair): Rect[] {
  const out: Rect[] = [];
  for (const l of c.lines) {
    const half = l.thickness / 2;
    const add = (x: number, y: number, w: number, h: number) => w > 0 && h > 0 && out.push({ rect: [x, y, w, h], opacity: l.opacity });
    add(-half - l.offset - l.length, -half, l.length, l.thickness);
    add(half + l.offset, -half, l.length, l.thickness);
    add(-half, -half - l.offset - l.vertical, l.thickness, l.vertical);
    add(-half, half + l.offset, l.thickness, l.vertical);
  }
  if (c.dot && c.dot.thickness > 0) out.push({ rect: [-c.dot.thickness / 2, -c.dot.thickness / 2, c.dot.thickness, c.dot.thickness], opacity: c.dot.opacity });
  return out;
}

const PLAIN: Crosshair = { color: "#00ffd0", outline: null, dot: null, lines: [{ opacity: 1, thickness: 2, length: 6, vertical: 6, offset: 3 }] };

export class Hud {
  constructor(
    private readonly c: CanvasRenderingContext2D,
    private readonly cross: Crosshair | null,
    /** Crosshair pixel -> screen: share of the picture height per pixel, and the horizontal stretch. */
    private readonly px: { perHeight: number; stretch: number },
  ) {}

  draw(s: HudState, w: number, h: number): void {
    const { c } = this;
    const u = h / 1080;
    const cx = w / 2;
    const cy = h / 2;
    c.clearRect(0, 0, w, h);
    c.save();
    if (s.hurt || s.dead) {
      const g = c.createRadialGradient(cx, cy, h * 0.35, cx, cy, w * 0.6);
      g.addColorStop(0, "rgba(255,30,40,0)");
      g.addColorStop(1, `rgba(255,30,40,${s.dead ? 0.55 : 0.4})`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    if (s.debuff) {
      // Not fully white: you see that you were flashed and still what you could not see.
      const left = (s.debuff.to - s.t) / Math.max(1, s.debuff.to - s.debuff.from);
      c.fillStyle = s.debuff.kind === "blind" ? `rgba(255,255,255,${0.3 + 0.5 * left})` : "rgba(120,90,220,.3)";
      c.fillRect(0, 0, w, h);
      this.label(`${s.debuff.kind === "blind" ? "FLASHED" : "STUNNED"} ${((s.debuff.to - s.t) / 1000).toFixed(1)}s`, cx, 190 * u, 52 * u);
    }
    if (s.frozen) {
      c.fillStyle = "rgba(0,0,0,.25)";
      c.fillRect(0, 0, w, h);
    }
    if (!s.dead) this.crosshair(cx, cy, h);
    if (s.hit) {
      c.strokeStyle = s.hit === "kill" ? "#ff4655" : "#fff";
      c.lineWidth = 3 * u;
      for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) this.line(cx + x * 10 * u, cy + y * 10 * u, cx + x * 20 * u, cy + y * 20 * u);
    }
    if (s.frozen && s.head) this.gap(s, s.head, w, h, u);
    if (s.line) this.label(s.line, cx, h - 70 * u, 34 * u);
    if (s.dead) this.label("You died", cx, 110 * u, 40 * u);
    c.restore();
  }

  private crosshair(cx: number, cy: number, h: number): void {
    const { c } = this;
    const look = this.cross ?? PLAIN;
    const ky = this.px.perHeight * h;
    const kx = ky * this.px.stretch;
    const rects = crosshairRects(look);
    if (look.outline) {
      const o = look.outline.thickness;
      for (const { rect: [x, y, rw, rh], opacity } of rects) {
        c.fillStyle = `rgba(0,0,0,${look.outline.opacity * opacity})`;
        c.fillRect(cx + (x - o) * kx, cy + (y - o) * ky, (rw + 2 * o) * kx, (rh + 2 * o) * ky);
      }
    }
    c.fillStyle = look.color;
    for (const { rect: [x, y, rw, rh], opacity } of rects) {
      c.globalAlpha = opacity;
      c.fillRect(cx + x * kx, cy + y * ky, rw * kx, rh * ky);
    }
    c.globalAlpha = 1;
  }

  /** Line from the crosshair to the enemy's head, kept inside the picture. */
  private gap(s: HudState, head: NonNullable<HudState["head"]>, w: number, h: number, u: number): void {
    const { c } = this;
    const cx = w / 2;
    const cy = h / 2;
    let dx = head.x - cx;
    let dy = head.y - cy;
    if (!head.front) [dx, dy] = [-dx, -dy];
    const k = Math.min(1, (w / 2 - 80 * u) / Math.max(1, Math.abs(dx)), (h / 2 - 160 * u) / Math.max(1, Math.abs(dy)));
    const x = cx + dx * k;
    const y = cy + dy * k;
    c.strokeStyle = "#ffd23f";
    c.lineWidth = 4 * u;
    c.setLineDash([14 * u, 10 * u]);
    this.line(cx, cy, x, y);
    c.setLineDash([]);
    c.beginPath();
    c.arc(x, y, 26 * u, 0, Math.PI * 2);
    c.stroke();
    const parts = [];
    if (Math.abs(head.yaw) >= 1) parts.push(`${Math.round(Math.abs(head.yaw))}° ${head.yaw > 0 ? "right" : "left"}`);
    if (Math.abs(head.pitch) >= 1) parts.push(`${Math.round(Math.abs(head.pitch))}° ${head.pitch > 0 ? "up" : "down"}`);
    this.label(`${s.enemy}'s head${parts.length ? `: ${parts.join(", ")}` : ""}`, Math.min(w - 230 * u, Math.max(230 * u, x)), y - 60 * u, 30 * u);
  }

  private line(x1: number, y1: number, x2: number, y2: number): void {
    this.c.beginPath();
    this.c.moveTo(x1, y1);
    this.c.lineTo(x2, y2);
    this.c.stroke();
  }

  private label(text: string, x: number, y: number, size: number): void {
    const { c } = this;
    c.font = `600 ${size}px "Segoe UI", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const tw = c.measureText(text).width + size * 1.2;
    c.fillStyle = "rgba(10,14,20,.72)";
    c.beginPath();
    c.roundRect(x - tw / 2, y - size * 0.85, tw, size * 1.7, size * 0.35);
    c.fill();
    c.fillStyle = "#fff";
    c.fillText(text, x, y + size * 0.05);
  }
}
