// The Coach panel: last replay summary, up to 3 clip cards (Watch / Train this), warmup, health dot, update status.
// Pure DOM from the PanelState contract; never uses innerHTML for data. Knows nothing about openVaim.
// Motion: the intro (panel wipe + staggered parts) plays once per open; re-renders from setState stay still.
// Controls use the kit's button family: Watch = CTA bar (strip grows, label fades in), Train this = notched secondary
// (draws open), clip cards = chevron slots that drop in one after another (all entries gated by data-intro).
import type { PanelState } from "@vaim-coach/contracts";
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

/** How long the open intro may run before the panel drops its animations (longest delay + duration, with margin). */
export const INTRO_MS = 1200;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (e instanceof HTMLButtonElement) e.type = "button";
  return e;
}

/** A control's own kit entry (class vc-in), at stagger index i. Plays only inside the panel intro (styles.ts). */
function entry<T extends HTMLElement>(e: T, i: number): T {
  e.classList.add("vc-in");
  e.style.setProperty("--vc-i", String(i));
  return e;
}

/** A part of the intro: kit motion class, keyframe and stagger index. */
function part<T extends HTMLElement>(e: T, i: number, keyframe?: string): T {
  e.classList.add("vc-anim");
  e.style.setProperty("--vc-i", String(i));
  if (keyframe) e.style.setProperty("--vc-a", keyframe);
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

type CarryOver = NonNullable<PanelState["carryOver"]>[number];
const SVG = "http://www.w3.org/2000/svg";
const W = 312, H = 44, LINE_H = 18, BAR_H = 16;

/**
 * One column per match, oldest left. Grey bar = rounds of the drill type played before that match;
 * red line = the match median, drawn so up = better (every metric is lower-is-better). Recent matches are bright.
 */
export function sparkline(doc: Document, c: CarryOver): SVGSVGElement {
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("width", String(W));
  svg.setAttribute("height", String(H));
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", c.line);
  const n = c.matches.length;
  const col = W / n;
  const maxR = Math.max(1, ...c.matches.map((m) => m.rounds));
  const meds = c.matches.map((m) => m.median);
  const lo = Math.min(...meds), hi = Math.max(...meds);
  const y = (v: number) => (hi === lo ? 4 + LINE_H / 2 : 4 + ((v - lo) / (hi - lo)) * LINE_H);
  const add = (tag: string, attrs: Record<string, string>) => {
    const e = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.appendChild(e);
    return e;
  };
  const firstRecent = n - c.recent;
  c.matches.forEach((m, i) => {
    const h = m.rounds ? Math.max(2, (m.rounds / maxR) * BAR_H) : 0;
    if (h) add("rect", { class: "vc-bar", x: (i * col + col * 0.3).toFixed(1), y: (H - h).toFixed(1), width: (col * 0.4).toFixed(1), height: h.toFixed(1), opacity: i >= firstRecent ? "1" : ".5" });
  });
  const pts = c.matches.map((m, i) => `${(i * col + col / 2).toFixed(1)},${y(m.median).toFixed(1)}`);
  add("polyline", { class: "vc-trend", points: pts.join(" ") });
  pts.forEach((p, i) => {
    const [cx = "0", cy = "0"] = p.split(",");
    add("circle", { class: "vc-trend", cx, cy, r: i >= firstRecent ? "3" : "2" });
  });
  return svg;
}

const canUpdate = (u: PanelState["update"]) => u.openVaim === "available" || u.coach === "available" || u.parser === "available";

const HEALTH_TITLE: Record<PanelState["health"], string> = {
  ok: "All Coach features work", degraded: "Some Coach features are off", down: "Coach is not connected",
};
const HEALTH_SHORT: Record<PanelState["health"], string> = { ok: "Online", degraded: "Partial", down: "Offline" };
const OUTCOME: Record<PanelState["clips"][number]["outcome"], string> = { won: "Won", lost: "Lost", traded: "Traded", disengaged: "Disengaged" };

export function createPanel(host: HTMLElement, onAction: (action: PanelAction) => void): PanelView {
  ensureStyles(host.ownerDocument);
  const root = el("section", "vc-root vc-panel vc-brackets vc-scroll");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Coach");
  root.hidden = true;
  // Keys and clicks in the panel must not reach the game's hotkeys or lobby handlers.
  for (const type of ["keydown", "keyup", "keypress", "pointerdown"]) root.addEventListener(type, (e) => e.stopPropagation());
  host.appendChild(root);
  let state: PanelState = EMPTY_STATE;
  let introTimer: ReturnType<typeof setTimeout> | null = null;

  /** A kit button; `at` = entry index (stagger) when it should play an entry inside the intro. */
  const button = (label: string, action: PanelAction, kind: "primary" | "ghost", at?: number) => {
    const b = el("button", `vc-btn vc-btn-${kind}`);
    b.append(el("span", undefined, label));
    if (kind === "primary") b.append(el("i", "vc-chev"));
    if (at !== undefined) entry(b, at);
    b.addEventListener("click", (e) => { e.stopPropagation(); try { onAction(action); } catch { /* never into the game */ } });
    return b;
  };

  function header(): HTMLElement {
    const head = part(el("header", "vc-ph"), 0, "vc-from-right");
    const top = el("div", "vc-ph-top");
    const close = el("button", "vc-icon-btn vc-close", "×");
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", (e) => { e.stopPropagation(); hide(); });
    top.append(el("span", "vc-label vc-label-gold", "Coach"), el("span", "vc-ph-sep"), el("span", "vc-label", "Last match"), close);

    const r = state.lastReplay;
    const title = el("div", "vc-ph-title");
    const h2 = el("h2", "vc-title", r ? (r.map ?? "Unknown map") : "No match yet");
    title.append(h2);
    if (r?.score) title.append(el("span", "vc-num vc-ph-score", r.score));
    const sub = el("p", "vc-ph-sub", r ? r.status : "Play a VALORANT match and Coach picks it up.");
    head.append(top, part(el("i", "vc-ph-bar"), 1, "vc-grow-x"), title, sub);
    return head;
  }

  function status(): HTMLElement {
    const strip = part(el("div", "vc-pstatus"), 1);
    const dot = el("span", "vc-dot");
    dot.dataset.health = state.health;
    dot.title = HEALTH_TITLE[state.health];
    const text = el("span", "vc-pstatus-text", HEALTH_SHORT[state.health]);
    text.title = dot.title;
    strip.append(dot, text);
    if (state.unreviewed > 0) strip.append(el("span", "vc-chip vc-chip-coral", `${state.unreviewed} new`));
    else if (state.clips.length) strip.append(el("span", "vc-chip", "Reviewed"));
    return strip;
  }

  function clipCard(clip: PanelState["clips"][number], n: number): HTMLElement {
    const card = entry(el("article", "vc-slot vc-clip"), 3 + n * 2);
    card.dataset.clip = clip.id;
    card.dataset.outcome = clip.outcome;
    const num = part(el("span", "vc-clip-num", String(n + 1).padStart(2, "0")), 4 + n * 2, "vc-flash");
    num.setAttribute("aria-hidden", "true");
    const meta = el("div", "vc-clip-meta");
    const what = [clip.weapon, clip.enemy_agent && `vs ${clip.enemy_agent}`].filter(Boolean).join(" · ");
    meta.append(el("span", "vc-label", what || `Round ${clip.round} · ${clip.t_round}`), el("span", `vc-chip vc-clip-out`, OUTCOME[clip.outcome]));
    const row = el("div", "vc-row");
    row.append(button("Watch", { type: "watchClip", clipId: clip.id }, "primary", 6 + n * 2), button("Train this", { type: "trainClip", clipId: clip.id }, "ghost", 7 + n * 2));
    const body = el("div", "vc-clip-body");
    body.append(meta, el("p", "vc-clip-line", clip.line), row);
    card.append(num, body);
    return card;
  }

  function warmup(i: number): HTMLElement {
    const block = part(el("div", "vc-card vc-warm"), i, "vc-from-right");
    const text = el("div", "vc-warm-text");
    text.append(el("span", "vc-label", "Warmup"), el("strong", "vc-warm-title", "In-game gap warmup"));
    const stripes = el("i", "vc-stripes vc-warm-stripes");
    block.append(stripes, text, button("Start", { type: "runWarmup" }, "ghost", i + 2));
    return block;
  }

  function footer(i: number): HTMLElement {
    const foot = part(el("footer", "vc-foot"), i, "vc-fade");
    const line = updateLine(state.update);
    const text = el("span", "vc-foot-text", line ?? "Everything is up to date");
    foot.dataset.update = line ? "pending" : "current";
    foot.append(el("i", "vc-foot-mark"), text);
    if (canUpdate(state.update)) foot.append(button("Update all", { type: "updateAll" }, "primary", i + 2));
    return foot;
  }

  function carryCard(c: CarryOver, i: number): HTMLElement {
    const card = part(el("div", "vc-card vc-carry"), i, "vc-from-right");
    card.dataset.metric = c.metric;
    card.dataset.trend = c.trend;
    card.append(el("p", "vc-carry-line", c.line), sparkline(host.ownerDocument, c));
    return card;
  }

  function render(): void {
    const body: HTMLElement[] = [header(), status()];
    const clips = state.clips.slice(0, 3);
    if (clips.length) {
      body.push(part(el("h3", "vc-label vc-psec", "Review these"), 2, "vc-fade"));
      clips.forEach((c, n) => body.push(clipCard(c, n)));
    }
    let i = 2 + clips.length + 1;
    const carry = state.carryOver ?? [];
    if (carry.length) {
      body.push(part(el("h3", "vc-label vc-psec", "Training → matches"), i, "vc-fade"));
      carry.forEach((c) => body.push(carryCard(c, ++i)));
    }
    body.push(warmup(++i), footer(++i));
    root.replaceChildren(...body);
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
    // Restart the one-shot intro: drop the attribute, force a style flush, set it again.
    delete root.dataset.intro;
    void root.offsetWidth;
    root.dataset.intro = "";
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
