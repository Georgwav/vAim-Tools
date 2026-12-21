// "Replays" in openVaim's home: a tab next to the game's own home tabs, and where the Replays screen sits (under
// the game's top nav). Only this file knows those places. The screen itself (ui/replays-view.ts) is generic.
// openVaim rebuilds its top nav now and then, so a page watcher (asleep while the pointer is locked) puts the tab back.
import type { Hook } from "./types.js";
import { guard, ok, fail } from "./types.js";
import { watchPage } from "./page-watch.js";

export const HOME_TABS = ".hall-topnav .hall-tabs";
const TOP_NAV = ".hall-topnav";
const GAME_TAB = "hall-tab";
const TAB_CLASS = "vc-replays-tab";
const STYLE_ID = "vc-replays-tab-style";
/** Set on <html> while the Replays screen is open, so the game's own current tab steps back. */
const OPEN_ATTR = "data-vc-replays";
const SVG = "http://www.w3.org/2000/svg";

/** Two ids, like the skin (skin/base.ts S): beats openVaim's one-id rules; with the skin, one more attribute beats it. */
const OWN = "html:not(#vc):not(#es) body";
const OPEN = `html[${OPEN_ATTR}]:not(#vc):not(#es) body`;
const OPEN_SKIN = `html[${OPEN_ATTR}][data-vc-skin][data-aim-local]:not(#vc):not(#es) body`;
const OTHER_ACTIVE = `${HOME_TABS} .${GAME_TAB}.is-active:not(.${TAB_CLASS})`;
const TAB_CSS = `
${OWN} .${TAB_CLASS}{position:relative;display:inline-flex;align-items:center;gap:7px}
${OWN} .${TAB_CLASS} .vc-rt-ico{width:13px;height:13px;flex:none;color:var(--vc-coral,#ff4655)}
${OWN} .${TAB_CLASS} .vc-rt-n{display:inline-grid;place-items:center;min-width:18px;height:15px;padding:0 5px;color:#fff;background:var(--vc-coral,#ff4655);
 font:700 10px/1 var(--vc-font,sans-serif);letter-spacing:0;font-variant-numeric:tabular-nums;clip-path:polygon(4px 0,100% 0,calc(100% - 4px) 100%,0 100%)}
${OWN} .${TAB_CLASS} .vc-rt-n[hidden]{display:none}
:is(${OPEN},${OPEN_SKIN}) ${OTHER_ACTIVE}{color:var(--vc-paper-dim,rgba(236,232,225,.62))!important;background:transparent!important}
:is(${OPEN},${OPEN_SKIN}) ${OTHER_ACTIVE}::after{opacity:0!important;transform:scaleX(0)!important}
`;

let onOpen: (() => void) | null = null;
let onLeave: (() => void) | null = null;
let active = false;
let count = 0;
let watching = false;

function ensureTabStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = TAB_CSS;
  (document.head ?? document.documentElement).appendChild(style);
}

/** Film frame with a play mark, sized like the tab text. */
function icon(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("class", "vc-rt-ico");
  svg.setAttribute("aria-hidden", "true");
  const frame = document.createElementNS(SVG, "path");
  frame.setAttribute("d", "M1.5 3.5h13v9h-13z M1.5 6h2 M1.5 10h2 M12.5 6h2 M12.5 10h2");
  frame.setAttribute("fill", "none");
  frame.setAttribute("stroke", "currentColor");
  frame.setAttribute("stroke-width", "1.4");
  const play = document.createElementNS(SVG, "path");
  play.setAttribute("d", "M6.6 5.6 10.4 8 6.6 10.4Z");
  play.setAttribute("fill", "currentColor");
  svg.append(frame, play);
  return svg;
}

function render(tab: HTMLButtonElement): void {
  tab.classList.toggle("is-active", active);
  tab.setAttribute("aria-pressed", String(active));
  const n = tab.querySelector<HTMLElement>(".vc-rt-n");
  if (n) { n.textContent = count > 9 ? "9+" : String(count); n.hidden = count <= 0; }
  tab.title = count > 0 ? `Replays: ${count} match${count === 1 ? "" : "es"} with new mistakes` : "Replays";
}

function build(): HTMLButtonElement {
  const tab = document.createElement("button");
  tab.type = "button";
  tab.className = `${GAME_TAB} ${TAB_CLASS}`; // the game's (and the skin's) tab look; ours adds the mark and count
  const label = document.createElement("span");
  label.textContent = "Replays";
  const n = document.createElement("b");
  n.className = "vc-rt-n";
  tab.append(icon(), label, n);
  // The game's tab bar may handle clicks on any .hall-tab: ours stop here.
  tab.addEventListener("click", (event) => { event.stopPropagation(); try { onOpen?.(); } catch { /* never into the game */ } });
  render(tab);
  return tab;
}

/** Puts the tab at the end of the home tabs if they are shown. Returns true when the tab is on the page. */
export function ensureTab(): boolean {
  const host = document.querySelector(HOME_TABS);
  if (!host) return false;
  ensureTabStyle();
  if (!host.querySelector(`:scope > .${TAB_CLASS}`)) host.append(build());
  return true;
}

/** A click on one of the game's own home tabs (or the home leaving the page) closes the Replays screen. */
function onGameTab(event: Event): void {
  if (!active) return;
  const t = event.target instanceof Element ? event.target : null;
  const tab = t?.closest(`.${GAME_TAB}`);
  if (tab && !tab.classList.contains(TAB_CLASS) && tab.closest(HOME_TABS)) { try { onLeave?.(); } catch { /* never into the game */ } }
}

export function mountReplaysTab(open: () => void, leave: () => void): void {
  onOpen = open;
  onLeave = leave;
  ensureTab();
  if (watching) return;
  watching = true;
  document.addEventListener("click", onGameTab, true);
  let queued = false;
  watchPage(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!ensureTab() && active) { try { onLeave?.(); } catch { /* never into the game */ } }
    });
  }, { childList: true, subtree: true });
}

/** Marks the tab as the current one while the Replays screen is open. */
export function setReplaysActive(on: boolean): void {
  active = on;
  if (on) document.documentElement.setAttribute(OPEN_ATTR, "");
  else document.documentElement.removeAttribute(OPEN_ATTR);
  document.querySelectorAll<HTMLButtonElement>(`.${TAB_CLASS}`).forEach(render);
}

/** Matches with new mistakes, shown on the tab. */
export function setReplaysCount(n: number): void {
  count = Math.max(0, Math.floor(Number(n) || 0));
  document.querySelectorAll<HTMLButtonElement>(`.${TAB_CLASS}`).forEach(render);
}

/** Where the screen starts: right under the game's top nav (one layout read, only when the screen opens). */
export function replaysTop(): number {
  const nav = document.querySelector(TOP_NAV);
  return nav ? Math.max(0, Math.round(nav.getBoundingClientRect().bottom)) : 0;
}

export const replaysHome: Hook = {
  feature: "replaysHome",
  probe: () => guard(() => {
    if (!document.querySelector(HOME_TABS)) return fail(`home tabs (${HOME_TABS}) not on this page`);
    return ok(document.querySelector(`.${TAB_CLASS}`) ? "Replays tab in the home tabs" : "home tabs found (Replays tab mounts with them)");
  }),
};
