// Collection overview: a VALORANT buy-menu style weapon grid in front of openVaim's own Collection page.
//
// openVaim draws Collection as `body > section.es-col` for ONE weapon at a time (window.__aimOpenCollection(id)
// re-renders it; its weapon tabs carry `data-weapon`). When the page opens, this hook shows an overview first:
// every VALORANT weapon by buy-menu category, each with the skin openVaim has equipped, its name and skin count.
// Weapons openVaim doesn't have yet are quiet locked tiles, so new guns appear on their own when openVaim adds
// them (the weapon list is read from openVaim's tabs at runtime; only the category map and names are ours).
// Clicking a tile opens openVaim's own detail for that weapon; a back control returns here.
//
// How it reads openVaim: for each weapon tab it calls openVaim's open(id) while the page is display:none (only its
// eager hero image loads; lazy tiles don't), then reads the hero render, the skin name and the "N skins" line.
// Nothing is written: equipping, downloads, buddies all stay openVaim's. Any failure removes the overview and
// leaves openVaim's Collection exactly as it is. Never in the in-round pause dialog (that copy lives in <dialog>),
// never while a round runs, only while Coach's skin is on (the look lives in skin/collection.ts).
//
// Motion: the tile's render flies into the detail stage (FLIP: a ghost image laid out at the destination, animated
// from the inverse transform, so it rasterises at full size), and back again. Transform/opacity only, one-shot,
// full motion only; reduced/off/prefers-reduced-motion switch instantly.
import type { ProbeResult } from "@vaim-coach/contracts";
import { guard, ok, fail, win, isFn } from "./types.js";
import { inRound } from "./page.js";
import { watchPage } from "./page-watch.js";

/** VALORANT's buy-menu columns. Ids match openVaim's weapon ids where openVaim has the gun. */
export const CATEGORIES: readonly { id: string; label: string; column: number; weapons: readonly [string, string][] }[] = [
  { id: "sidearms", label: "Sidearms", column: 0, weapons: [["classic", "Classic"], ["shorty", "Shorty"], ["frenzy", "Frenzy"], ["ghost", "Ghost"], ["sheriff", "Sheriff"]] },
  { id: "smgs", label: "SMGs", column: 1, weapons: [["stinger", "Stinger"], ["spectre", "Spectre"]] },
  { id: "shotguns", label: "Shotguns", column: 1, weapons: [["bucky", "Bucky"], ["judge", "Judge"]] },
  { id: "melee", label: "Melee", column: 1, weapons: [["melee", "Melee"]] },
  { id: "rifles", label: "Rifles", column: 2, weapons: [["bulldog", "Bulldog"], ["guardian", "Guardian"], ["phantom", "Phantom"], ["vandal", "Vandal"]] },
  { id: "snipers", label: "Sniper rifles", column: 3, weapons: [["marshal", "Marshal"], ["outlaw", "Outlaw"], ["operator", "Operator"]] },
  { id: "mgs", label: "Machine guns", column: 3, weapons: [["ares", "Ares"], ["odin", "Odin"]] },
];
const KNOWN = new Set(CATEGORIES.flatMap((c) => c.weapons.map(([id]) => id)));

/** What the overview shows for one weapon openVaim has. */
export interface WeaponInfo { id: string; label: string; skins: number; skin: string; src: string }
export interface Scan { weapons: Map<string, WeaponInfo>; order: string[]; buddies: boolean }

const PAGE = "body > section.es-col:not(.es-lb)";
const MODE_ATTR = "data-vc-cov";
const PICK_ATTR = "data-vc-col-pick";
const PICK_VAR = "--vc-col-pick";
const NAME_VAR = "--vc-col-weapon";
const ROOT_ID = "vc-cov";
const FLY_MS = 640;
const FADE_MS = 280;

const openFn = (): ((id?: string) => void) | null => { const f = win().__aimOpenCollection; return isFn(f) ? f : null; };

export function probe(): ProbeResult {
  return guard(() => (openFn() ? ok("collection open() found") : fail("window.__aimOpenCollection missing")));
}

/** Reads every weapon openVaim's Collection offers, by rendering each one into the (hidden) page. */
export function scan(page: Element, open: (id: string) => void): Scan | null {
  const tabs = [...page.querySelectorAll<HTMLElement>(".es-col-tabs:not(.es-buddy-guns) > button[data-weapon]")];
  const ids = tabs.map((t) => t.dataset.weapon ?? "").filter((id) => /^[a-z0-9-]{1,40}$/.test(id));
  const labels = new Map(tabs.map((t) => [t.dataset.weapon ?? "", (t.textContent ?? "").trim()]));
  const weapons = new Map<string, WeaponInfo>();
  for (const id of ids) {
    if (id === "buddies") continue;
    open(id);
    const hero = page.querySelector<HTMLImageElement>(".es-col-hero");
    const count = /(\d+)/.exec(page.querySelector(".es-col-head p")?.textContent ?? "")?.[1];
    weapons.set(id, {
      id,
      label: labels.get(id) || id,
      skins: count ? Number(count) : page.querySelectorAll(".es-col-row .es-col-tile").length,
      skin: (page.querySelector(".es-col-info > b")?.textContent ?? "").trim(),
      src: hero?.getAttribute("src") ?? "",
    });
  }
  if (!weapons.size) return null;
  return { weapons, order: [...weapons.keys()], buddies: ids.includes("buddies") };
}

type Motion = "full" | "reduced" | "off";
function motion(doc: Document): Motion {
  const m = doc.documentElement.getAttribute("data-vc-motion");
  const reduce = doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (m === "off" || reduce) return "off";
  return m === "reduced" ? "reduced" : "full";
}

interface Box { left: number; top: number; width: number; height: number }
/** Where an <img> actually draws its picture (object-fit: contain, or a box with height:auto before it loads). */
function drawn(img: HTMLImageElement, aspect?: number): Box | null {
  const r = img.getBoundingClientRect();
  if (!r.width) return null;
  const a = aspect || (img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0);
  if (!a) return r.height ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  if (!r.height) { const h = r.width / a; return { left: r.left, top: r.top - h / 2, width: r.width, height: h }; }
  const w = Math.min(r.width, r.height * a), h = w / a;
  return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
}

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Builds the overview grid (DOM only, no data in markup). */
export function buildView(doc: Document, data: Scan, onPick: (id: string, tile: HTMLElement) => void): HTMLElement {
  const view = el(doc, "div", "vc-cov-view");
  const head = el(doc, "div", "vc-cov-head");
  const crumb = el(doc, "span", "vc-cov-crumb", "Collection");
  const total = [...data.weapons.values()].reduce((n, w) => n + w.skins, 0);
  const meta = el(doc, "span", "vc-cov-meta");
  meta.append(el(doc, "b", "", String(total)), doc.createTextNode(" skins"), el(doc, "i", ""), el(doc, "b", "", String(data.weapons.size)), doc.createTextNode(" weapons"));
  head.append(crumb, meta);

  const grid = el(doc, "div", "vc-cov-grid");
  const cols = [0, 1, 2, 3, 4].map((c) => { const col = el(doc, "div", "vc-cov-col"); col.style.setProperty("--vc-c", String(c)); grid.append(col); return col; });
  const rows = [0, 0, 0, 0, 0];
  const nextRow = (column: number) => { const r = rows[column] ?? 0; rows[column] = r + 1; return String(r); };
  const tile = (id: string, name: string, info: WeaponInfo | undefined, column: number) => {
    const t = el(doc, info ? "button" : "div", info ? "vc-cov-tile" : "vc-cov-tile is-locked");
    t.style.setProperty("--vc-r", nextRow(column));
    t.dataset.weapon = id;
    t.append(el(doc, "span", "vc-cov-sweep"));
    if (info) {
      (t as HTMLButtonElement).type = "button";
      const img = el(doc, "img", "vc-cov-img");
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      if (info.src) img.src = info.src;
      t.append(img);
      const label = el(doc, "span", "vc-cov-name", info.label || name);
      t.append(label);
      if (info.skin && info.skin.toLowerCase() !== (info.label || name).toLowerCase()) {
        t.classList.add("is-skinned");
        t.append(el(doc, "span", "vc-cov-skin", info.skin));
      }
      const count = el(doc, "span", "vc-cov-count", String(info.skins));
      count.title = `${info.skins} skin${info.skins === 1 ? "" : "s"}`;
      t.append(count);
      t.setAttribute("aria-label", `${info.label || name}: ${info.skin || "default"} equipped, ${info.skins} skins`);
      t.addEventListener("click", () => onPick(id, t));
    } else {
      t.setAttribute("aria-disabled", "true");
      t.append(el(doc, "span", "vc-cov-name", name), el(doc, "span", "vc-cov-soon", "Not in openVaim yet"));
    }
    t.append(el(doc, "span", "vc-cov-edge"));
    return t;
  };
  let heading = 0;
  const group = (label: string, column: number) => {
    const g = el(doc, "section", "vc-cov-group");
    const h = el(doc, "h2", "vc-cov-h", label);
    h.style.setProperty("--vc-h", String(heading++));
    g.append(h);
    cols[column]?.append(g);
    return g;
  };
  for (const c of CATEGORIES) {
    const g = group(c.label, c.column);
    for (const [id, name] of c.weapons) g.append(tile(id, name, data.weapons.get(id), c.column));
  }
  // guns openVaim adds that we don't know yet still show up (and stay clickable)
  const extra = data.order.filter((id) => !KNOWN.has(id));
  if (extra.length) {
    const g = group("More", 4);
    for (const id of extra) g.append(tile(id, data.weapons.get(id)?.label ?? id, data.weapons.get(id), 4));
  }
  if (data.buddies) {
    const g = group("Buddies", 4);
    const b = el(doc, "button", "vc-cov-tile vc-cov-buddies");
    b.type = "button";
    b.dataset.weapon = "buddies";
    b.style.setProperty("--vc-r", nextRow(4));
    b.append(el(doc, "span", "vc-cov-sweep"), el(doc, "span", "vc-cov-charm"), el(doc, "span", "vc-cov-name", "Gun buddies"), el(doc, "span", "vc-cov-edge"));
    b.addEventListener("click", () => onPick("buddies", b));
    g.append(b);
  }
  // loadout summary: one tick per VALORANT weapon, lit where openVaim has it
  const stats = el(doc, "section", "vc-cov-group vc-cov-stats");
  stats.style.setProperty("--vc-r", nextRow(4));
  const sh = el(doc, "h2", "vc-cov-h", "Arsenal");
  sh.style.setProperty("--vc-h", String(heading++));
  const big = el(doc, "div", "vc-cov-big");
  big.append(el(doc, "b", "", String([...KNOWN].filter((id) => data.weapons.has(id)).length + extra.length)), el(doc, "span", "", `/ ${KNOWN.size + extra.length} weapons`));
  const ticks = el(doc, "div", "vc-cov-ticks");
  CATEGORIES.forEach((c) => c.weapons.forEach(([id], i) => {
    const k = el(doc, "i", data.weapons.has(id) ? "is-on" : "");
    if (i === 0) k.classList.add("is-first");
    ticks.append(k);
  }));
  stats.append(sh, big, ticks, el(doc, "p", "vc-cov-note", "New guns appear here as openVaim adds them."));
  cols[4]?.append(stats);

  view.append(head, grid);
  return view;
}

/** Mounts the overview; returns how to stop. `enabled` gates it (the skin feature). */
export function mountCollectionOverview(enabled: () => boolean, doc: Document = document): () => void {
  let page: HTMLElement | null = null;
  let root: HTMLElement | null = null;
  let mode: "overview" | "detail" = "overview";
  let busy = false;
  let syncing = false;
  let shownName: string | null = null;
  const html = doc.documentElement;

  const teardown = () => {
    root?.remove(); root = null; page = null; busy = false;
    html.removeAttribute(MODE_ATTR); html.removeAttribute(PICK_ATTR); html.style.removeProperty(PICK_VAR); html.style.removeProperty(NAME_VAR); shownName = null;
    doc.querySelectorAll(".vc-cov-ghost,.vc-cov-streak").forEach((g) => g.remove());
  };
  const safe = (fn: () => void) => () => { try { fn(); } catch (e) { console.warn("[vaim-coach] collection overview:", e); teardown(); } };

  function place(): void {
    if (!root || !page) return;
    const cs = doc.defaultView?.getComputedStyle(page);
    root.style.top = cs?.top && cs.top !== "auto" ? cs.top : "64px";
    root.style.bottom = cs?.bottom && cs.bottom !== "auto" ? cs.bottom : "0px";
  }

  function ensureRoot(): HTMLElement {
    if (root?.isConnected) return root;
    root = el(doc, "div", "vc-cov");
    root.id = ROOT_ID;
    const back = el(doc, "button", "vc-btn vc-btn-ghost vc-cov-back");
    back.type = "button";
    back.setAttribute("aria-label", "Back to all weapons");
    back.append(el(doc, "span", "vc-cov-arrow"), el(doc, "span", "", "All weapons"));
    back.addEventListener("click", safe(() => showOverview(true)));
    root.append(back);
    doc.body.append(root);
    return root;
  }

  function showOverview(fromDetail: boolean): void {
    const open = openFn();
    if (!page || !open || busy) return;
    // where the detail's render is now (for the flight back), before the page hides
    const hero = fromDetail ? page.querySelector<HTMLImageElement>(".es-col-hero") : null;
    const from = hero ? drawn(hero) : null;
    const weaponNow = page.querySelector<HTMLElement>(".es-col-tabs:not(.es-buddy-guns) > button.is-on")?.dataset.weapon;
    html.setAttribute(MODE_ATTR, "overview");
    const data = scan(page, open);
    if (!data) { teardown(); return; }
    const r = ensureRoot();
    place();
    r.querySelector(".vc-cov-view")?.remove();
    const view = buildView(doc, data, (id, tile) => safe(() => openDetail(id, tile))());
    if (fromDetail) view.classList.add("is-return");
    r.append(view);
    r.dataset.mode = mode = "overview";
    const target = weaponNow ? view.querySelector<HTMLElement>(`.vc-cov-tile[data-weapon="${weaponNow}"] .vc-cov-img`) : null;
    if (from && hero && target instanceof HTMLImageElement && motion(doc) === "full") flyBack(hero, from, target);
    view.querySelector<HTMLElement>("button.vc-cov-tile")?.focus({ preventScroll: true });
  }

  function openDetail(id: string, tile: HTMLElement): void {
    const open = openFn();
    if (!page || !open || busy || mode !== "overview") return;
    const img = tile.querySelector<HTMLImageElement>(".vc-cov-img");
    const from = img ? drawn(img) : null;
    html.removeAttribute(PICK_ATTR);
    open(id);
    html.setAttribute(MODE_ATTR, "detail");
    const r = ensureRoot();
    r.dataset.mode = mode = "detail";
    nameWeapon();
    const view = r.querySelector<HTMLElement>(".vc-cov-view");
    const m = motion(doc);
    if (!view) return;
    if (m === "off") { view.remove(); return; }
    // the overview stays on top and fades, so the detail's own open choreography plays underneath
    view.classList.add("is-leaving");
    tile.classList.add("is-launch");
    const fade = view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: m === "full" ? FADE_MS : 160, delay: m === "full" ? 120 : 0, easing: "linear", fill: "forwards" });
    const done = () => view.remove();
    fade.addEventListener("finish", done);
    fade.addEventListener("cancel", done);
    const hero = page.querySelector<HTMLImageElement>(".es-col-hero");
    if (m === "full" && img && from && hero) flyIn(img, from, hero);
  }

  /** The tile's render flies onto the stage. */
  function flyIn(img: HTMLImageElement, from: Box, hero: HTMLImageElement): void {
    const aspect = from.width / from.height;
    const to = drawn(hero, hero.naturalWidth ? 0 : aspect);
    if (!to) return;
    hero.style.setProperty("animation", "none");
    hero.style.setProperty("opacity", "0");
    const reveal = () => { hero.style.removeProperty("opacity"); };
    fly(img.currentSrc || img.src, from, to, false, reveal);
  }

  /** The detail's render flies back into its tile. */
  function flyBack(hero: HTMLImageElement, from: Box, target: HTMLImageElement): void {
    const to = drawn(target, from.width / from.height);
    if (!to) return;
    target.style.setProperty("opacity", "0");
    fly(hero.currentSrc || hero.src, from, to, true, () => target.style.removeProperty("opacity"));
  }

  function fly(src: string, from: Box, to: Box, back: boolean, landed: () => void): void {
    busy = true;
    // laid out at the bigger box, so it rasterises sharp, and moved there from the other box by transform
    const big = back ? from : to, small = back ? to : from;
    const g = el(doc, "img", "vc-cov-ghost");
    g.alt = "";
    g.src = src;
    Object.assign(g.style, { left: `${big.left}px`, top: `${big.top}px`, width: `${big.width}px`, height: `${big.height}px` });
    doc.body.append(g);
    const s = small.width / big.width;
    const at = `translate(${small.left - big.left}px,${small.top - big.top}px) scale(${s})`;
    const lift = `translate(${(small.left - big.left) * 0.42}px,${(small.top - big.top) * 0.42 - 18}px) scale(${s + (1 - s) * 0.62})`;
    const frames = back
      ? [{ transform: "none", opacity: 1 }, { transform: lift, opacity: 1, offset: 0.45 }, { transform: at, opacity: 1 }]
      : [{ transform: at, opacity: 1 }, { transform: lift, opacity: 1, offset: 0.55 }, { transform: "none", opacity: 1 }];
    const a = g.animate(frames, { duration: back ? FLY_MS - 120 : FLY_MS, easing: "cubic-bezier(.65,0,.2,1)", fill: "forwards" });
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      busy = false;
      try { landed(); } catch { /* the page re-rendered */ }
      const out = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "linear", fill: "forwards" });
      out.addEventListener("finish", () => g.remove());
      out.addEventListener("cancel", () => g.remove());
      if (!back) streak(to);
    };
    a.addEventListener("finish", end);
    a.addEventListener("cancel", end);
    // never strand the ghost (hidden tab, throttled timers)
    setTimeout(() => { end(); g.remove(); }, FLY_MS + 600);
  }

  /** A light streak across the render as it lands. */
  function streak(box: Box): void {
    const s = el(doc, "span", "vc-cov-streak");
    Object.assign(s.style, { left: `${box.left - box.width * 0.1}px`, top: `${box.top + box.height * 0.5}px`, width: `${box.width * 1.2}px` });
    doc.body.append(s);
    const a = s.animate([
      { transform: "scaleX(0)", opacity: 0 },
      { transform: "scaleX(1)", opacity: 1, offset: 0.4 },
      { transform: "scaleX(1) scaleY(.2)", opacity: 0 },
    ], { duration: 520, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
    a.addEventListener("finish", () => s.remove());
    a.addEventListener("cancel", () => s.remove());
    setTimeout(() => s.remove(), 1200);
  }

  /** The detail's weapon name, as a CSS string for the stage watermark (text only, quotes and backslashes escaped). */
  function nameWeapon(): void {
    if (!page || mode !== "detail") return;
    const raw = (page.querySelector(".es-col-tabs:not(.es-buddy-guns) > button.is-on")?.textContent ?? "").trim();
    const name = [...raw].filter((ch) => ch >= " " && ch !== "\u007f").join("").slice(0, 40);
    if (name === shownName) return;
    shownName = name;
    if (name) html.style.setProperty(NAME_VAR, `"${name.replace(/["\\]/g, "\\$&")}"`); else html.style.removeProperty(NAME_VAR);
  }

  /** Remembers what kind of pick re-rendered the detail (skin, variant, weapon), so the look can animate it. */
  function onPageClick(e: Event): void {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const sw = t.closest<HTMLElement>(".es-col-swatches button");
    if (sw) {
      html.setAttribute(PICK_ATTR, "variant");
      const c = sw.style.getPropertyValue("--sw");
      if (c && /^#[0-9a-f]{3,8}$/i.test(c.trim())) html.style.setProperty(PICK_VAR, c.trim()); else html.style.removeProperty(PICK_VAR);
    } else if (t.closest(".es-col-tile")) html.setAttribute(PICK_ATTR, "skin");
    else if (t.closest(".es-col-tabs button")) html.setAttribute(PICK_ATTR, "weapon");
    else if (t.closest(".es-col-kicker") && mode === "detail" && !busy) safe(() => showOverview(true))();
  }

  const sync = safe(() => {
    const on = enabled() && html.hasAttribute("data-vc-skin") && !inRound() && openFn();
    const found = on ? doc.querySelector<HTMLElement>(PAGE) : null;
    if (!found) { if (page || root) teardown(); return; }
    if (found === page) { if (!root?.isConnected) teardown(); else { place(); nameWeapon(); } return; }
    teardown();
    page = found;
    page.addEventListener("click", onPageClick, true);
    mode = "overview";
    showOverview(false);
  });

  const onResize = () => place();
  doc.defaultView?.addEventListener("resize", onResize);
  // Runs in the observer's microtask, before the next paint: the overview covers the page in the same frame it opens.
  const observer = watchPage(() => {
    if (syncing) return;
    syncing = true;
    try { sync(); } finally { syncing = false; }
  }, { childList: true, subtree: true });
  sync();
  return () => {
    observer.disconnect();
    doc.defaultView?.removeEventListener("resize", onResize);
    teardown();
  };
}
