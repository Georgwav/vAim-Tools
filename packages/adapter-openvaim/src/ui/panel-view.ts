// The Coach panel: last replay summary, up to 3 clip cards (Watch / Train this), warmup, health dot, update status.
// Pure DOM from the PanelState contract; never uses innerHTML for data. Knows nothing about openVaim.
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (e instanceof HTMLButtonElement) e.type = "button";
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

export function createPanel(host: HTMLElement, onAction: (action: PanelAction) => void): PanelView {
  ensureStyles(host.ownerDocument);
  const root = el("section", "vc-panel");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Coach");
  root.hidden = true;
  // Keys and clicks in the panel must not reach the game's hotkeys or lobby handlers.
  for (const type of ["keydown", "keyup", "keypress", "pointerdown"]) root.addEventListener(type, (e) => e.stopPropagation());
  host.appendChild(root);
  let state: PanelState = EMPTY_STATE;

  const button = (label: string, action: PanelAction, primary = false) => {
    const b = el("button", primary ? "vc-primary" : undefined, label);
    b.addEventListener("click", (e) => { e.stopPropagation(); try { onAction(action); } catch { /* never into the game */ } });
    return b;
  };

  function render(): void {
    const header = el("header");
    const dot = el("span", "vc-dot");
    dot.dataset.health = state.health;
    dot.title = state.health === "ok" ? "All Coach features work" : state.health === "degraded" ? "Some Coach features are off" : "Coach is not connected";
    const close = el("button", "vc-close", "×");
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", (e) => { e.stopPropagation(); hide(); });
    header.append(dot, el("h2", undefined, "Coach"), close);

    const body: HTMLElement[] = [header];
    const r = state.lastReplay;
    body.push(el("p", "vc-summary", r
      ? [r.map, r.score, r.status].filter(Boolean).join(" · ")
      : "No replay analysed yet. Play a VALORANT match and Coach picks it up."));
    if (state.clips.length) {
      body.push(el("h3", undefined, state.unreviewed ? `Review these (${state.unreviewed} new)` : "Review these"));
      for (const clip of state.clips.slice(0, 3)) {
        const card = el("div", "vc-clip");
        card.dataset.clip = clip.id;
        const row = el("div", "vc-row");
        row.append(button("Watch", { type: "watchClip", clipId: clip.id }, true), button("Train this", { type: "trainClip", clipId: clip.id }));
        card.append(el("p", undefined, clip.line), row);
        body.push(card);
      }
    }
    const carry = state.carryOver ?? [];
    if (carry.length) {
      body.push(el("h3", undefined, "Training → matches"));
      for (const c of carry) {
        const card = el("div", "vc-carry");
        card.dataset.metric = c.metric;
        card.dataset.trend = c.trend;
        card.append(el("p", undefined, c.line), sparkline(host.ownerDocument, c));
        body.push(card);
      }
    }
    body.push(el("h3", undefined, "Warmup"));
    const warm = el("div", "vc-row");
    warm.append(button("In-game gap warmup", { type: "runWarmup" }));
    body.push(warm);
    const foot = el("div", "vc-foot");
    foot.append(el("span", undefined, updateLine(state.update) ?? "Everything is up to date"));
    if (canUpdate(state.update)) foot.append(button("Update all", { type: "updateAll" }, true));
    body.push(foot);
    root.replaceChildren(...body);
  }

  function show(): void { root.hidden = false; }
  function hide(): void { root.hidden = true; }
  render();
  return {
    element: root,
    setState(next) { state = next; render(); },
    show, hide,
    toggle() { root.hidden = !root.hidden; return !root.hidden; },
    isOpen: () => !root.hidden,
    destroy() { root.remove(); },
  };
}
