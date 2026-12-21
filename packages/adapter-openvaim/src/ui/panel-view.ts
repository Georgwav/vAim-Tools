// The Coach screen ("03 // COACH"): a full screen under the game's top bar, cinematic rather than a dashboard. Left: the
// screen title, the last match and one line on what Coach is doing (connecting / not running / analyzing / ready),
// then one focal (the biggest leak as a huge number, or the pipeline step while analyzing) and a band of few big
// numbers. Right: top weaknesses and the clips as typographic bands with Watch / Train, the training carry-over. Base:
// the update strip and the TRAIN call to action. Pure DOM from the PanelState contract; never innerHTML for data.
// Knows nothing about openVaim.
// Motion: one multi-part intro per open (the screen wipes in from the right, the title wipes, the focal number drops,
// the stats rise, bands slide in, the CTA grows from its coral strip last), timed by choreograph() cues. Re-renders
// after the intro stay still; nothing runs while the screen is hidden. Esc (or a click on the top bar) closes it.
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
  /** Coach was asked for a state: with no answer within ANSWER_MS the screen says Coach is not running. */
  awaitAnswer(): void;
  mode(): PanelMode;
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
export const CUES = { panel: 0, head: 120, hero: 160, focus: 300, stats: 440, list: 380, clips: 620, carry: 760, foot: 800, cta: 880 } as const;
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

const canUpdate = (u: PanelState["update"]) => u.openVaim === "available" || u.coach === "available" || u.parser === "available";

/**
 * What Coach is doing, for the panel's headline and the top-bar button: `connecting` until the first state arrives,
 * `offline` when Coach stopped answering or reports no game link, `analyzing` while the last replay is in the pipeline.
 */
export type PanelMode = "connecting" | "offline" | "analyzing" | "waiting" | "failed" | "empty" | "ready";
const BUSY = ["queued", "converting", "ingesting", "analyzing"] as const;
const BUSY_LABEL = ["Queued", "Converting", "Reading", "Analyzing"] as const;
export function panelMode(state: PanelState, link: boolean | null): PanelMode {
  if (link === false || state.health === "down") return "offline";
  if (link === null) return "connecting";
  const s = state.lastReplay?.status;
  if (!s) return "empty";
  if ((BUSY as readonly string[]).includes(s)) return "analyzing";
  return s === "waiting_for_parser" ? "waiting" : s === "failed" ? "failed" : "ready";
}
/** Status pill per mode (the dot keeps the health colors; analyzing pulses amber). */
const PILL: Record<PanelMode, string> = {
  connecting: "Connecting", offline: "Not running", analyzing: "Analyzing", waiting: "Coach running",
  failed: "Coach running", empty: "Coach running", ready: "Coach running",
};
/** The line under the title (template text, never LLM). */
function leadLine(mode: PanelMode, state: PanelState): string {
  switch (mode) {
    case "connecting": return "Waking Coach up…";
    case "offline": return "Coach isn't answering. Start VaimCoach and this screen fills in by itself.";
    case "analyzing": return "Reading your last match. The clips land here when it's done.";
    case "waiting": return "This VALORANT patch is new. Coach analyzes it as soon as its replay parser is out.";
    case "failed": return "Coach couldn't read your last match. The next one gets a fresh try.";
    case "empty": return "Play a VALORANT match and Coach picks it up.";
    case "ready": return state.unreviewed > 0 ? `${state.unreviewed} clip${state.unreviewed === 1 ? "" : "s"} waiting for your review` : "All clips reviewed";
  }
}
const HOW = [
  ["Play VALORANT", "Coach picks up every new replay by itself."],
  ["Coach reads it", "Each duel measured against your own baseline. Plain numbers, no guesses."],
  ["Review, then train", "Watch your worst moments here and drill exactly that gap."],
] as const;
/** How long the panel waits for Coach's answer after it asked, before it says Coach is not running. */
export const ANSWER_MS = 3500;

const HEALTH_TITLE: Record<PanelState["health"], string> = {
  ok: "All Coach features work", degraded: "Some Coach features are off", down: "Coach is not connected",
};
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

/** What the screen tells its owner: every change of what Coach is doing, and every open / close. */
export interface PanelEvents { mode?(mode: PanelMode): void; open?(isOpen: boolean): void }

/**
 * `events` hear what Coach is doing and when the screen opens or closes (the top-bar button shows both). The panel is a full screen
 * under the game's top bar (its top edge: --vc-cp-top on the element); Esc and a click on the top bar close it.
 */
export function createPanel(host: HTMLElement, onAction: (action: PanelAction) => void, events: PanelEvents = {}): PanelView {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  ensureStyles(doc);
  const root = el("section", "vc-root vc-panel vc-cp");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Coach");
  root.tabIndex = -1;
  root.hidden = true;
  // Keys and clicks in the panel must not reach the game's hotkeys or lobby handlers.
  for (const type of ["keydown", "keyup", "keypress", "pointerdown"]) root.addEventListener(type, (e) => e.stopPropagation());
  host.appendChild(root);
  let state: PanelState = EMPTY_STATE;
  /** null = no answer from Coach yet, false = it stopped answering. */
  let link: boolean | null = null;
  let mode: PanelMode = "connecting";
  let introTimer: ReturnType<typeof setTimeout> | null = null;
  let answerTimer: ReturnType<typeof setTimeout> | null = null;

  const fire = (action: PanelAction) => (e: Event) => { e.stopPropagation(); try { onAction(action); } catch { /* never into the game */ } };
  const button = (label: string, action: PanelAction, cls: string) => {
    const b = el("button", cls);
    b.append(el("span", undefined, label));
    b.append(el("i", "vc-chev")); // every action button: the chevron slides on hover (kit)
    b.addEventListener("click", fire(action));
    return b;
  };
  const sub = (label: string, at = "") => {
    const row = cue(el("div", "vc-cp-sub"), at);
    row.append(el("span", "vc-label vc-psec", label), el("i", "vc-ruler"));
    return row;
  };

  function header(): HTMLElement {
    const head = cue(el("header", "vc-cp-head"), "head");
    const close = el("button", "vc-icon-btn vc-close");
    close.append(el("span", undefined, "×"));
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", (e) => { e.stopPropagation(); hide(); });
    const pill = el("span", "vc-cp-health");
    pill.dataset.health = state.health;
    pill.title = mode === "offline" ? HEALTH_TITLE.down : HEALTH_TITLE[state.health];
    const dot = el("span", "vc-dot");
    dot.dataset.health = mode === "offline" ? "down" : state.health;
    pill.append(dot, el("span", "vc-pstatus-text", PILL[mode]));
    const back = el("span", "vc-cp-back");
    back.append(el("b", "vc-kbd", "Esc"), doc.createTextNode("Back"));
    const kick = el("span", "vc-cp-kick");
    kick.append(el("b", undefined, "03"), doc.createTextNode(" // Coach · Weakness report"));
    head.append(kick, pill, back, close);
    return head;
  }

  /** Title block: the screen's name, the last match and one line on what Coach is doing. */
  function hero(): HTMLElement {
    const r = state.lastReplay;
    const box = cue(el("div", "vc-cp-hero"), "hero");
    const meta = el("div", "vc-cp-meta");
    meta.append(el("span", "vc-cp-map", r ? (r.map ?? "Unknown map") : "No match yet"));
    if (r?.score) meta.append(el("span", "vc-cp-score", r.score));
    if (state.unreviewed > 0) meta.append(el("span", "vc-chip vc-chip-coral vc-cp-new", `${state.unreviewed} new`));
    else if (state.clips.length) meta.append(el("span", "vc-chip vc-chip-line vc-cp-new", "Reviewed"));
    box.append(el("h2", "vc-display vc-cp-title", "Coach"), meta, el("p", "vc-cp-status", leadLine(mode, state)));
    return box;
  }

  /** The focal: the worst clip as one big number, or what Coach is busy with. */
  function focus(): HTMLElement {
    const box = cue(el("div", "vc-cp-focus"), "focus");
    const worst = weaknesses(state.clips)[0]?.worst;
    if (mode === "ready" && worst) {
      const v = metricValue(worst.dominant, worst.value);
      const num = el("span", "vc-cp-big", v.value);
      num.append(el("small", undefined, v.unit));
      const side = el("div", "vc-cp-fside");
      const line = el("p", "vc-cp-fline", worst.line);
      side.append(el("b", "vc-cp-fname", METRIC_LABEL[worst.dominant]),
        el("span", "vc-cp-fsub", [`R${worst.round + 1} ${worst.t_round}`, worst.weapon, worst.enemy_agent && `vs ${worst.enemy_agent}`].filter(Boolean).join(" · ")),
        line, button("Watch the clip", { type: "watchClip", clipId: worst.id }, "vc-btn-primary vc-cp-fwatch"));
      box.dataset.mode = "ready";
      box.append(el("span", "vc-cp-flabel", "Biggest leak"), num, side);
      return box;
    }
    box.dataset.mode = mode;
    if (mode === "analyzing") {
      const at = (BUSY as readonly string[]).indexOf(state.lastReplay?.status ?? "");
      const steps = el("ol", "vc-cp-steps");
      BUSY_LABEL.forEach((l, i) => {
        const s = el("li", undefined, l);
        s.dataset.step = i < at ? "done" : i === at ? "now" : "next";
        steps.append(s);
      });
      box.append(el("span", "vc-cp-flabel", "Working on it"), el("b", "vc-cp-fname", BUSY_LABEL[Math.max(0, at)]), steps);
    } else {
      const word = { connecting: "Linking", offline: "Offline", waiting: "New patch", failed: "No read", empty: "Standby", ready: "Clean" }[mode];
      box.append(el("span", "vc-cp-flabel", mode === "offline" ? "Coach status" : "Status"), el("b", "vc-cp-fname vc-cp-fword", word));
    }
    return box;
  }

  function stat(label: string, value: string, unit: string, delta: string, tone: "up" | "down" | "flat"): HTMLElement {
    const s = cue(el("div", "vc-stat vc-cp-stat"), "");
    s.dataset.tone = tone;
    const num = el("span", "vc-stat-num", value);
    if (unit) num.append(el("small", undefined, unit));
    s.append(el("span", "vc-stat-label", label), num, el("span", `vc-stat-delta${tone === "up" ? " is-up" : tone === "down" ? " is-down" : ""}`, delta));
    return s;
  }

  /** A few big numbers in one band: to review, last score, the training carry-over metrics (their chart is on the right). */
  function stats(): HTMLElement {
    const band = cue(el("div", "vc-cp-stats"), "stats");
    const clips = state.clips.length;
    const r = state.lastReplay;
    const share = scoreShare(r?.score ?? null);
    band.append(
      stat("To review", String(state.unreviewed), clips ? `/${clips}` : "", clips ? `${clips} clip${clips === 1 ? "" : "s"} from the last match` : "No clips yet", state.unreviewed > 0 ? "down" : "flat"),
      stat("Last match", r?.score ?? "—", "", r ? (r.map ?? "Unknown map") : "Waiting for a match", share === null ? "flat" : share > 0.5 ? "up" : share < 0.5 ? "down" : "flat"),
    );
    for (const c of state.carryOver ?? []) {
      const last = c.matches[c.matches.length - 1];
      const v = metricValue(c.metric, last?.median ?? 0);
      const s = stat(METRIC_LABEL[c.metric], v.value, v.unit, `${TREND_TEXT[c.trend]} · last ${c.recent}`, c.trend === "better" ? "up" : c.trend === "worse" ? "down" : "flat");
      s.dataset.metric = c.metric;
      band.append(s);
    }
    return band;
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
      b.append(el("b", "vc-cp-row-n", String(n + 1)), text, el("span", `${SEVERITY_CHIP[sev]} vc-cp-sev`, sev));
      b.addEventListener("click", fire({ type: "watchClip", clipId: w.worst.id }));
      li.append(b);
      ol.append(li);
    });
    return [sub("Top weaknesses", "list-60"), ol];
  }

  /** With nothing to review yet: how Coach works, three numbered bands (template text). */
  function howTo(): HTMLElement[] {
    const ol = el("ol", "vc-cp-list vc-cp-how");
    HOW.forEach(([t, d], n) => {
      const li = cue(el("li", "vc-cp-row-btn"), n === 0 ? "list" : "");
      const text = el("span", "vc-cp-row-text");
      text.append(el("strong", undefined, t), el("small", undefined, d));
      li.append(el("b", "vc-cp-row-n", String(n + 1)), text);
      ol.append(li);
    });
    return [sub("How Coach works", "list-60"), ol];
  }

  /** One clip as a band: number, round and time, metric, value, outcome, the template line, Watch / Train. */
  function clipRow(clip: Clip, n: number): HTMLElement {
    const row = cue(el("article", "vc-clip"), n === 0 ? "clips" : "");
    row.dataset.clip = clip.id;
    row.dataset.outcome = clip.outcome;
    const num = el("span", "vc-clip-num", String(n + 1).padStart(2, "0"));
    num.setAttribute("aria-hidden", "true");
    const v = metricValue(clip.dominant, clip.value);
    const mid = el("div", "vc-clip-mid");
    const top = el("div", "vc-clip-meta");
    top.append(el("b", "vc-clip-name", METRIC_LABEL[clip.dominant]), el("span", "vc-label", `R${clip.round + 1} · ${clip.t_round}`), el("span", "vc-chip vc-clip-out", OUTCOME[clip.outcome]));
    const line = el("p", "vc-clip-line", clip.line);
    line.title = clip.line;
    mid.append(top, line);
    const acts = el("div", "vc-clip-acts");
    acts.append(button("Watch", { type: "watchClip", clipId: clip.id }, "vc-btn-primary vc-clip-watch"), button("Train this", { type: "trainClip", clipId: clip.id }, "vc-btn vc-btn-ghost vc-btn-sm vc-clip-train"));
    const what = [clip.weapon, clip.enemy_agent && `vs ${clip.enemy_agent}`].filter(Boolean).join(" · ");
    if (what) row.title = what;
    row.append(num, mid, el("span", "vc-clip-val", `${v.value}${v.unit}`), acts);
    return row;
  }

  function carryRow(c: CarryOver, i: number): HTMLElement {
    const card = cue(el("div", "vc-carry"), i === 0 ? "carry" : "");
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
    box.append(cue(el("span", "vc-label vc-cp-cta-sub", "In-game gap warmup · AI playlist"), "cta+500"), b);
    return box;
  }

  function footer(): HTMLElement {
    const foot = cue(el("footer", "vc-foot"), "foot");
    const line = updateLine(state.update);
    foot.dataset.update = line ? "pending" : "current";
    foot.append(el("i", "vc-foot-mark"), el("span", "vc-foot-text", line ?? "Everything is up to date"));
    if (canUpdate(state.update)) foot.append(button("Update all", { type: "updateAll" }, "vc-btn-primary"));
    return foot;
  }

  function render(): void {
    const next = panelMode(state, link);
    if (next !== mode) { mode = next; try { events.mode?.(mode); } catch { /* never into the game */ } }
    root.dataset.mode = mode;
    const left = el("div", "vc-cp-main");
    left.append(hero(), focus(), stats());
    const right = el("div", "vc-cp-side vc-scroll");
    const weak = weaknessList();
    right.append(...(weak.length ? weak : howTo()));
    const clips = state.clips.slice(0, 3);
    if (clips.length) {
      const list = el("div", "vc-cp-clips");
      clips.forEach((c, n) => list.append(clipRow(c, n)));
      right.append(sub("Review these", "clips-60"), list);
    }
    const carry = state.carryOver ?? [];
    if (carry.length) {
      right.append(sub("Training → matches", "carry-60"));
      carry.forEach((c, i) => right.append(carryRow(c, i)));
    }
    const base = el("div", "vc-cp-base");
    base.append(footer(), cta());
    root.replaceChildren(el("i", "vc-cp-glow"), el("i", "vc-cp-ghost"), header(), left, right, base);
    if (root.dataset.intro !== undefined) choreograph(root, { cues: CUES, stagger: 60 }); // data came in mid-intro
  }

  /** The screen wipes in (its own entry), then every [data-vc] part plays at its cue. */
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
  function stopWaiting(): void {
    if (answerTimer !== null) clearTimeout(answerTimer);
    answerTimer = null;
  }

  /** Esc closes the screen before the page's own Esc runs (window capture is the first listener); held Esc is ignored. */
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || root.hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) hide();
  };
  /** A press outside the screen (the game's top bar) closes it; the Coach button toggles it itself. */
  const onPress = (e: Event) => {
    const t = e.target as Element | null;
    if (!root.hidden && t && !root.contains(t) && !t.closest?.(".vc-coach-btn")) hide();
  };

  function show(): void {
    if (!root.hidden) return;
    root.hidden = false;
    root.dataset.state = "open";
    root.dataset.intro = "";
    win?.addEventListener("keydown", onKey, true);
    doc.addEventListener("pointerdown", onPress, true);
    play();
    try { root.focus({ preventScroll: true }); events.open?.(true); } catch { /* never into the game */ }
    if (introTimer !== null) clearTimeout(introTimer);
    introTimer = setTimeout(endIntro, INTRO_MS);
  }
  function hide(): void {
    const was = !root.hidden;
    endIntro();
    win?.removeEventListener("keydown", onKey, true);
    doc.removeEventListener("pointerdown", onPress, true);
    root.hidden = true;
    root.dataset.state = "closed";
    if (was) try { events.open?.(false); } catch { /* never into the game */ }
  }
  render();
  root.dataset.state = "closed";
  return {
    element: root,
    setState(next) { stopWaiting(); state = next; link = true; render(); },
    awaitAnswer() {
      stopWaiting();
      answerTimer = setTimeout(() => { answerTimer = null; link = false; render(); }, ANSWER_MS);
    },
    mode: () => mode,
    show, hide,
    toggle() { if (root.hidden) show(); else hide(); return !root.hidden; },
    isOpen: () => !root.hidden,
    destroy() { endIntro(); stopWaiting(); hide(); root.remove(); },
  };
}
