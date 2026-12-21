// The Coach panel ("03 COACH"): weakness stats as big condensed numbers with trend lines, top weaknesses as numbered
// rows with severity chips, clips as chevron slot cards, trainer → match carry-over, a TRAIN call to action and the
// update strip. Pure DOM from the PanelState contract (nothing else is shown); never uses innerHTML for data. Knows
// nothing about openVaim.
// Motion: one multi-part intro per open (panel wipes down, header rule grows, stats rise with their meters and trend
// lines drawing, rows slide in, slots drop tip-first, the CTA grows from a coral strip before its label fades in),
// timed by choreograph() cues. Re-renders after the intro stay still; nothing runs while the panel is hidden.
import type { MetricName, PanelState } from "@vaim-coach/contracts";
import { choreograph } from "@vaim-coach/ui-theme";
import { ensureStyles } from "./styles.js";

export type PanelAction =
  | { type: "watchClip"; clipId: string }
  | { type: "trainClip"; clipId: string }
  | { type: "runWarmup" }
  | { type: "updateAll" };

export interface PanelView {
  readonly element: HTMLElement;
  setState(state: PanelState): void;
  show(): void;
  hide(): void;
  toggle(): boolean;
  isOpen(): boolean;
  destroy(): void;
}

export const EMPTY_STATE: PanelState = {
  unreviewed: 0, lastReplay: null, clips: [], health: "ok",
  update: { coach: "current", openVaim: "unknown", parser: "current" },
};

/** Intro cues (ms from open). The CTA is last: its strip grows, then its label fades in (~1 s). */
export const CUES = { panel: 0, head: 90, kick: 180, stats: 240, list: 420, clips: 560, carry: 720, cta: 840, foot: 900 } as const;
/** How long the open intro may run before the panel drops its animations (last cue + its longest part, with margin). */
export const INTRO_MS = 2000;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (e instanceof HTMLButtonElement) e.type = "button";
  return e;
}

/** Marks an element for the intro: data-vc cue ("" = previous + stagger). */
function cue<T extends HTMLElement>(e: T, at = ""): T {
  e.dataset.vc = at;
  return e;
}

export function updateLine(u: PanelState["update"]): string | null {
  const parts: string[] = [];
  if (u.openVaim === "available") parts.push("openVaim update available");
  if (u.coach === "available") parts.push("Coach update available");
  if (u.coach === "downloading") parts.push("Coach update downloading");
  if (u.coach === "held") parts.push("Coach update on hold (canary failed)");
  if (u.parser === "available") parts.push("Replay parser update available");
  if (u.parser === "waiting") parts.push("Waiting for a replay parser for this VALORANT patch");
  return parts.length ? parts.join(" · ") : null;
}

/** Short names for the metrics (template text, never LLM). */
export const METRIC_LABEL: Record<MetricName, string> = {
  xhair_yaw_err: "Crosshair yaw",
  xhair_pitch_err: "Crosshair height",
  flick_err: "Flick error",
  overshoot: "Overshoot",
  t_first_shot: "First shot",
  t_first_dmg: "Time to damage",
  moving_shot_share: "Moving shots",
  off_head_share: "Off head level",
  settle_ms: "Settle time",
};

/** Units of the metrics (mirrors contracts METRIC_UNITS; a type import keeps zod out of the in-page bundle). */
const UNIT: Record<MetricName, "deg" | "ms" | "share"> = {
  xhair_yaw_err: "deg", xhair_pitch_err: "deg", flick_err: "deg", overshoot: "deg",
  t_first_shot: "ms", t_first_dmg: "ms", moving_shot_share: "share", off_head_share: "share", settle_ms: "ms",
};

/** A metric value as big number + unit: 12.4 / ° , 212 / ms , 61 / %. */
export function metricValue(metric: MetricName, value: number): { value: string; unit: string } {
  const unit = UNIT[metric];
  const v = Math.abs(value);
  if (unit === "deg") return { value: v.toFixed(v < 10 ? 1 : 0), unit: "°" };
  if (unit === "ms") return { value: String(Math.round(v)), unit: "ms" };
  return { value: String(Math.round(v * 100)), unit: "%" };
}

/** Severity of a weakness from its worst clip's distance to the player's own baseline. */
export function severity(z: number): "high" | "mid" | "low" {
  const a = Math.abs(z);
  return a >= 2.5 ? "high" : a >= 1.5 ? "mid" : "low";
}

type Clip = PanelState["clips"][number];
export interface Weakness { metric: MetricName; clips: Clip[]; worst: Clip }

/** Clips grouped by their dominant metric, worst first (largest |z|). */
export function weaknesses(clips: readonly Clip[]): Weakness[] {
  const by = new Map<MetricName, Clip[]>();
  for (const c of clips) by.set(c.dominant, [...(by.get(c.dominant) ?? []), c]);
  const out: Weakness[] = [];
  for (const [metric, list] of by) {
    const worst = list.reduce((a, b) => (Math.abs(b.z) > Math.abs(a.z) ? b : a));
    out.push({ metric, clips: list, worst });
  }
  return out.sort((a, b) => Math.abs(b.worst.z) - Math.abs(a.worst.z));
}

type CarryOver = NonNullable<PanelState["carryOver"]>[number];
const SVG = "http://www.w3.org/2000/svg";
const W = 312, H = 44, LINE_H = 18, BAR_H = 16;

function svgEl(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const e = doc.createElementNS(SVG, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

/**
 * One column per match, oldest left. Grey bar = rounds of the drill type played before that match;
 * the line = the match median, drawn so up = better (every metric is lower-is-better). Recent matches are bright.
 */
export function sparkline(doc: Document, c: CarryOver): SVGSVGElement {
  const svg = svgEl(doc, "svg", { viewBox: `0 0 ${W} ${H}`, width: String(W), height: String(H), role: "img", "aria-label": c.line, preserveAspectRatio: "none" }) as SVGSVGElement;
  const n = c.matches.length;
  const col = W / n;
  const maxR = Math.max(1, ...c.matches.map((m) => m.rounds));
  const meds = c.matches.map((m) => m.median);
  const lo = Math.min(...meds), hi = Math.max(...meds);
  const y = (v: number) => (hi === lo ? 4 + LINE_H / 2 : 4 + ((v - lo) / (hi - lo)) * LINE_H);
  const firstRecent = n - c.recent;
  svg.append(svgEl(doc, "rect", { class: "vc-recent", x: (firstRecent * col).toFixed(1), y: "0", width: (c.recent * col).toFixed(1), height: String(H) }));
  c.matches.forEach((m, i) => {
    const h = m.rounds ? Math.max(2, (m.rounds / maxR) * BAR_H) : 0;
    if (h) svg.append(svgEl(doc, "rect", { class: "vc-bar", x: (i * col + col * 0.3).toFixed(1), y: (H - h).toFixed(1), width: (col * 0.4).toFixed(1), height: h.toFixed(1), opacity: i >= firstRecent ? "1" : ".5" }));
  });
  const pts = c.matches.map((m, i) => `${(i * col + col / 2).toFixed(1)},${y(m.median).toFixed(1)}`);
  svg.append(svgEl(doc, "polyline", { class: "vc-trend", points: pts.join(" ") }));
  pts.forEach((p, i) => {
    const [cx = "0", cy = "0"] = p.split(",");
    svg.append(svgEl(doc, "circle", { class: "vc-trend", cx, cy, r: i >= firstRecent ? "3" : "2" }));
  });
  return svg;
}

/** The stat tile's trend line: the match medians, up = better, last point marked. */
export function trendLine(doc: Document, c: CarryOver): SVGSVGElement {
  const w = 120, h = 22;
  const svg = svgEl(doc, "svg", { viewBox: `0 0 ${w} ${h}`, class: "vc-cp-trend", "aria-hidden": "true", preserveAspectRatio: "none" }) as SVGSVGElement;
  const meds = c.matches.map((m) => m.median);
  const lo = Math.min(...meds), hi = Math.max(...meds);
  const n = meds.length;
  const pts = meds.map((v, i) => [2 + (i * (w - 4)) / Math.max(1, n - 1), hi === lo ? h / 2 : 3 + ((v - lo) / (hi - lo)) * (h - 6)] as const);
  const p = pts.map(([x, yy]) => `${x.toFixed(1)},${yy.toFixed(1)}`).join(" ");
  svg.append(svgEl(doc, "polyline", { class: "vc-cp-trend-area", points: `2,${h} ${p} ${w - 2},${h}` }));
  svg.append(svgEl(doc, "polyline", { class: "vc-cp-trend-line", points: p, pathLength: "1" }));
  const last = pts[n - 1];
  if (last) svg.append(svgEl(doc, "circle", { class: "vc-cp-trend-dot", cx: last[0].toFixed(1), cy: last[1].toFixed(1), r: "2.5" }));
  return svg;
}

const canUpdate = (u: PanelState["update"]) => u.openVaim === "available" || u.coach === "available" || u.parser === "available";

const HEALTH_TITLE: Record<PanelState["health"], string> = {
  ok: "All Coach features work", degraded: "Some Coach features are off", down: "Coach is not connected",
};
const HEALTH_SHORT: Record<PanelState["health"], string> = { ok: "Live", degraded: "Partial", down: "Offline" };
const OUTCOME: Record<Clip["outcome"], string> = { won: "Won", lost: "Lost", traded: "Traded", disengaged: "Left" };
const SEVERITY_CHIP = { high: "vc-chip vc-chip-coral", mid: "vc-chip vc-chip-gold", low: "vc-chip vc-chip-line" } as const;
const TREND_TEXT = { better: "▲ better", worse: "▼ worse", same: "— steady" } as const;

/** "13–11" → my rounds share (0..1), or null. */
function scoreShare(score: string | null): number | null {
  const m = score ? /^(\d+)\D+(\d+)$/.exec(score.trim()) : null;
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  return a + b > 0 ? a / (a + b) : null;
}

export function createPanel(host: HTMLElement, onAction: (action: PanelAction) => void): PanelView {
  const doc = host.ownerDocument;
  ensureStyles(doc);
  const root = el("section", "vc-root vc-panel vc-cp");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Coach");
  root.hidden = true;
  // Keys and clicks in the panel must not reach the game's hotkeys or lobby handlers.
  for (const type of ["keydown", "keyup", "keypress", "pointerdown"]) root.addEventListener(type, (e) => e.stopPropagation());
  host.appendChild(root);
  let state: PanelState = EMPTY_STATE;
  let introTimer: ReturnType<typeof setTimeout> | null = null;

  const fire = (action: PanelAction) => (e: Event) => { e.stopPropagation(); try { onAction(action); } catch { /* never into the game */ } };
  const button = (label: string, action: PanelAction, cls: string) => {
    const b = el("button", cls);
    b.append(el("span", undefined, label));
    if (cls.includes("vc-btn-primary") || cls.includes("vc-cta")) b.append(el("i", "vc-chev"));
    b.addEventListener("click", fire(action));
    return b;
  };
  const sub = (label: string, at = "") => {
    const row = cue(el("div", "vc-cp-sub"), at);
    row.append(el("span", "vc-label vc-psec", label), el("i", "vc-ruler"));
    return row;
  };

  function header(): HTMLElement {
    const head = cue(el("header", "vc-panel-head vc-cp-head"), "head");
    const close = el("button", "vc-icon-btn vc-close");
    close.append(el("span", undefined, "×"));
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", (e) => { e.stopPropagation(); hide(); });
    const health = el("span", "vc-cp-health");
    health.dataset.health = state.health;
    const dot = el("span", "vc-dot");
    dot.dataset.health = state.health;
    health.title = HEALTH_TITLE[state.health];
    health.append(dot, el("span", "vc-pstatus-text", HEALTH_SHORT[state.health]));
    head.append(el("span", "vc-idx", "03"), el("h2", "vc-display vc-cp-title", "Coach"), health, close);
    return head;
  }

  function kick(): HTMLElement {
    const r = state.lastReplay;
    const box = cue(el("div", "vc-cp-kick"), "kick");
    const top = el("div", "vc-cp-kick-row");
    top.append(el("span", "vc-kicker", "Weakness report"), el("span", "vc-title vc-cp-map", r ? (r.map ?? "Unknown map") : "No match yet"));
    if (state.unreviewed > 0) top.append(el("span", "vc-chip vc-chip-coral vc-cp-new", `${state.unreviewed} new`));
    else if (state.clips.length) top.append(el("span", "vc-chip vc-chip-line vc-cp-new", "Reviewed"));
    box.append(top, el("p", "vc-cp-status", r ? r.status : "Play a VALORANT match and Coach picks it up."));
    return box;
  }

  function stat(label: string, value: string, unit: string, delta: string, tone: "up" | "down" | "flat", graph: Element, at: string): HTMLElement {
    const s = cue(el("div", "vc-stat vc-cp-stat"), at);
    s.dataset.tone = tone;
    const num = el("span", "vc-stat-num", value);
    if (unit) num.append(el("small", undefined, unit));
    s.append(el("span", "vc-stat-label", label), num, graph, el("span", `vc-stat-delta${tone === "up" ? " is-up" : tone === "down" ? " is-down" : ""}`, delta));
    return s;
  }
  const meter = (v: number, color: string) => {
    const m = el("span", "vc-meter");
    const i = el("i");
    i.style.setProperty("--vc-v", `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`);
    i.style.setProperty("--vc-meter-c", color);
    m.append(i);
    return m;
  };

  function stats(): HTMLElement {
    const grid = el("div", "vc-cp-stats");
    const clips = state.clips.length;
    const out: HTMLElement[] = [];
    out.push(stat("To review", String(state.unreviewed), clips ? `/${clips}` : "", clips ? `${clips} clip${clips === 1 ? "" : "s"} from the last match` : "No clips yet",
      state.unreviewed > 0 ? "down" : "flat", meter(clips ? state.unreviewed / clips : 0, "var(--vc-coral)"), "stats"));
    const r = state.lastReplay;
    const share = scoreShare(r?.score ?? null);
    out.push(stat("Last match", r?.score ?? "—", "", r ? (r.map ?? "Unknown map") : "Waiting for a match",
      share === null ? "flat" : share > 0.5 ? "up" : share < 0.5 ? "down" : "flat", meter(share ?? 0, share !== null && share > 0.5 ? "var(--vc-teal)" : "var(--vc-paper)"), ""));
    for (const c of state.carryOver ?? []) {
      const last = c.matches[c.matches.length - 1];
      const v = metricValue(c.metric, last?.median ?? 0);
      const s = stat(METRIC_LABEL[c.metric], v.value, v.unit, `${TREND_TEXT[c.trend]} · last ${c.recent}`, c.trend === "better" ? "up" : c.trend === "worse" ? "down" : "flat", trendLine(doc, c), "");
      s.dataset.metric = c.metric;
      out.push(s);
    }
    grid.append(...out);
    return grid;
  }

  function weaknessList(): HTMLElement[] {
    const list = weaknesses(state.clips);
    if (!list.length) return [];
    const ol = el("ol", "vc-cp-list");
    list.forEach((w, n) => {
      const li = cue(el("li", "vc-cp-row"), n === 0 ? "list" : "");
      li.dataset.metric = w.metric;
      const b = el("button", "vc-cp-row-btn");
      b.title = `Watch the worst one: ${w.worst.line}`;
      const v = metricValue(w.metric, w.worst.value);
      const text = el("span", "vc-cp-row-text");
      const count = `${w.clips.length} clip${w.clips.length === 1 ? "" : "s"}`;
      text.append(el("strong", undefined, METRIC_LABEL[w.metric]), el("small", undefined, `${count} · worst ${v.value}${v.unit} · R${w.worst.round + 1} ${w.worst.t_round}`));
      const sev = severity(w.worst.z);
      const chip = el("span", `${SEVERITY_CHIP[sev]} vc-cp-sev`, sev);
      b.append(el("b", "vc-cp-row-n", String(n + 1)), text, chip);
      b.addEventListener("click", fire({ type: "watchClip", clipId: w.worst.id }));
      li.append(b);
      ol.append(li);
    });
    return [sub("Top weaknesses", "list-60"), ol];
  }

  function clipCard(clip: Clip, n: number): HTMLElement {
    const card = cue(el("article", "vc-slot vc-clip"), n === 0 ? "clips" : "");
    card.dataset.clip = clip.id;
    card.dataset.outcome = clip.outcome;
    if (n === 0 && clip.outcome !== "won") card.classList.add("is-on");
    const top = el("div", "vc-clip-meta");
    const num = el("span", "vc-clip-num", String(n + 1).padStart(2, "0"));
    num.setAttribute("aria-hidden", "true");
    top.append(num, el("span", "vc-label", `R${clip.round + 1} · ${clip.t_round}`));
    const v = metricValue(clip.dominant, clip.value);
    const name = el("b", "vc-clip-name", METRIC_LABEL[clip.dominant]);
    const val = el("span", "vc-clip-val", `${v.value}${v.unit}`);
    const what = [clip.weapon, clip.enemy_agent && `vs ${clip.enemy_agent}`].filter(Boolean).join(" · ");
    const sub2 = el("div", "vc-clip-sub");
    sub2.append(val, el("span", "vc-chip vc-clip-out", OUTCOME[clip.outcome]));
    const line = el("p", "vc-clip-line", clip.line);
    line.title = clip.line;
    const row = el("div", "vc-row");
    row.append(button("Watch", { type: "watchClip", clipId: clip.id }, "vc-btn vc-btn-primary vc-clip-watch"), button("Train this", { type: "trainClip", clipId: clip.id }, "vc-btn vc-btn-ghost vc-clip-train"));
    card.append(top, name, sub2);
    if (what) card.title = what;
    card.append(line, row);
    return card;
  }

  function carryCard(c: CarryOver, i: number): HTMLElement {
    const card = cue(el("div", "vc-card vc-carry"), i === 0 ? "carry" : "");
    card.dataset.metric = c.metric;
    card.dataset.trend = c.trend;
    const head = el("div", "vc-carry-head");
    head.append(el("span", "vc-label", METRIC_LABEL[c.metric]), el("span", `vc-chip ${c.trend === "better" ? "vc-chip-teal" : c.trend === "worse" ? "vc-chip-coral" : "vc-chip-line"}`, c.trend));
    card.append(head, el("p", "vc-carry-line", c.line), sparkline(doc, c));
    return card;
  }

  function cta(): HTMLElement {
    const box = el("div", "vc-cp-train");
    const b = cue(button("Train now", { type: "runWarmup" }, "vc-cta vc-cp-cta"), "cta");
    b.title = "In-game gap warmup, built from these weaknesses";
    box.append(b, cue(el("span", "vc-label vc-cp-cta-sub", "In-game gap warmup · AI playlist"), "cta+500"));
    return box;
  }

  function footer(): HTMLElement {
    const foot = cue(el("footer", "vc-foot"), "foot");
    const line = updateLine(state.update);
    foot.dataset.update = line ? "pending" : "current";
    foot.append(el("i", "vc-foot-mark"), el("span", "vc-foot-text", line ?? "Everything is up to date"));
    if (canUpdate(state.update)) foot.append(button("Update all", { type: "updateAll" }, "vc-btn vc-btn-primary vc-btn-sm"));
    return foot;
  }

  function render(): void {
    const body = el("div", "vc-cp-body vc-scroll");
    body.append(kick(), stats(), ...weaknessList());
    const clips = state.clips.slice(0, 3);
    if (clips.length) {
      const grid = el("div", "vc-cp-clips");
      grid.dataset.n = String(clips.length);
      clips.forEach((c, n) => grid.append(clipCard(c, n)));
      body.append(sub("Review these", "clips-60"), grid);
    }
    const carry = state.carryOver ?? [];
    if (carry.length) {
      body.append(sub("Training → matches", "carry-60"));
      carry.forEach((c, i) => body.append(carryCard(c, i)));
    }
    root.replaceChildren(el("i", "vc-cp-glow"), header(), body, cta(), footer());
    if (root.dataset.intro !== undefined) choreograph(root, { cues: CUES, stagger: 60 }); // data came in mid-intro
  }

  /** The panel wipes down (its own entry), then every [data-vc] part plays at its cue. */
  function play(): void {
    root.classList.remove("vc-in");
    void root.offsetWidth;
    root.style.setProperty("--vc-at", "0ms");
    root.classList.add("vc-in");
    choreograph(root, { cues: CUES, stagger: 60 });
  }

  function endIntro(): void {
    if (introTimer !== null) clearTimeout(introTimer);
    introTimer = null;
    delete root.dataset.intro;
  }

  function show(): void {
    if (!root.hidden) return;
    root.hidden = false;
    root.dataset.state = "open";
    root.dataset.intro = "";
    play();
    if (introTimer !== null) clearTimeout(introTimer);
    introTimer = setTimeout(endIntro, INTRO_MS);
  }
  function hide(): void {
    endIntro();
    root.hidden = true;
    root.dataset.state = "closed";
  }
  render();
  root.dataset.state = "closed";
  return {
    element: root,
    setState(next) { state = next; render(); },
    show, hide,
    toggle() { if (root.hidden) show(); else hide(); return !root.hidden; },
    isOpen: () => !root.hidden,
    destroy() { endIntro(); root.remove(); },
  };
}
