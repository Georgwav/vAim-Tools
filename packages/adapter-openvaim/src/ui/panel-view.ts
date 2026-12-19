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
