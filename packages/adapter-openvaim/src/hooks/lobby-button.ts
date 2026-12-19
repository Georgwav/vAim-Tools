// Coach button in openVaim's lobby top bar, with a badge for unreviewed clips.
// openVaim's lobby-bar.js rebuilds its own ".es-bar" (the element right before ".hall-topnav-right") whenever
// the sidebar changes, so we never put anything inside that bar: our button is the first child of
// ".hall-topnav-right", and a page watcher puts it back if the game re-renders the top nav.
import type { Hook } from "./types.js";
import { guard, ok, fail } from "./types.js";
import { watchPage } from "./page-watch.js";

export const TOP_RIGHT = ".hall-topnav > .hall-topnav-right";
const BUTTON_CLASS = "vc-coach-btn";

let count = 0;
let onClick: (() => void) | null = null;
let watching = false;

function render(button: HTMLButtonElement): void {
  const b = button.querySelector<HTMLElement>(".vc-badge");
  if (b) { b.textContent = count > 9 ? "9+" : String(count); b.hidden = count <= 0; }
  button.title = count > 0 ? `Coach: ${count} clip${count === 1 ? "" : "s"} to review` : "Coach";
  button.setAttribute("aria-label", button.title);
}

function build(): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `es-bar-btn ${BUTTON_CLASS}`; // borrow the bar's look; our own CSS adds the badge
  const label = document.createElement("span");
  label.textContent = "Coach";
  const dot = document.createElement("b");
  dot.className = "vc-badge";
  button.append(label, dot);
  button.addEventListener("click", (event) => { event.stopPropagation(); try { onClick?.(); } catch { /* never into the game */ } });
  render(button);
  return button;
}

/** Puts the button in place if the lobby top bar is shown. Returns true when the button is on the page. */
export function ensureButton(): boolean {
  const host = document.querySelector(TOP_RIGHT);
  if (!host) return false;
  let button = host.querySelector<HTMLButtonElement>(`:scope > .${BUTTON_CLASS}`);
  if (!button) { button = build(); host.prepend(button); }
  return true;
}

export function mountLobbyButton(click: () => void): void {
  onClick = click;
  ensureButton();
  if (watching) return;
  watching = true;
  let queued = false;
  watchPage(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; ensureButton(); });
  }, { childList: true, subtree: true });
}

export function setBadge(n: number): void {
  count = Math.max(0, Math.floor(Number(n) || 0));
  document.querySelectorAll<HTMLButtonElement>(`.${BUTTON_CLASS}`).forEach(render);
}

export const lobbyButton: Hook = {
  feature: "lobbyButton",
  probe: () => guard(() => document.querySelector(TOP_RIGHT)
    ? ok("lobby top bar found")
    : fail(`lobby top bar (${TOP_RIGHT}) not on this page`)),
};

export const badge: Hook = {
  feature: "badge",
  probe: () => guard(() => {
    if (document.querySelector(`.${BUTTON_CLASS} .vc-badge`)) return ok("badge on the Coach button");
    return document.querySelector(TOP_RIGHT) ? ok("lobby top bar found (badge mounts with the button)") : fail("no lobby top bar for the badge");
  }),
};
