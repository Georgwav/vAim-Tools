// @vitest-environment happy-dom
/* eslint-disable @typescript-eslint/no-non-null-assertion -- test lookups on a known fixture */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { CATEGORIES, buildView, mountCollectionOverview, probe, scan } from "../src/hooks/collection-overview.js";

// A made-up openVaim Collection: one weapon at a time in body > section.es-col, re-rendered by open(id).
const GUNS: Record<string, { label: string; skins: string[]; equipped: string }> = {
  ghost: { label: "Ghost", skins: ["Ghost", "Smite Ghost"], equipped: "Smite Ghost" },
  vandal: { label: "Vandal", skins: ["Vandal", "Prime Vandal", "Rogue Vandal"], equipped: "Vandal" },
  melee: { label: "Melee", skins: ["Tactical Knife"], equipped: "Tactical Knife" },
  raygun: { label: "Ray Gun", skins: ["Ray Gun"], equipped: "Ray Gun" }, // a gun openVaim might add later
};

function fakeOpenVaim(withBuddies = true): { open: Mock<(id?: string) => void>; page: () => HTMLElement | null } {
  let page: HTMLElement | null = null;
  let current = "vandal";
  const render = () => {
    if (!page) return;
    const g = GUNS[current]!;
    page.replaceChildren();
    const head = document.createElement("div"); head.className = "es-col-head";
    const kicker = document.createElement("span"); kicker.className = "es-col-kicker"; kicker.textContent = "Collection";
    const p = document.createElement("p"); p.textContent = `${g.skins.length} skins · applied the next time you start a round`;
    head.append(kicker, p);
    const stage = document.createElement("div"); stage.className = "es-col-stage";
    const hero = document.createElement("img"); hero.className = "es-col-hero"; hero.setAttribute("src", `/aim-ui/collection/${current}--${g.equipped.toLowerCase().replace(/ /g, "-")}.webp`);
    stage.append(hero);
    const info = document.createElement("div"); info.className = "es-col-info";
    const b = document.createElement("b"); b.textContent = g.equipped; info.append(b);
    const tabs = document.createElement("div"); tabs.className = "es-col-tabs";
    for (const id of [...Object.keys(GUNS), ...(withBuddies ? ["buddies"] : [])]) {
      const t = document.createElement("button"); t.dataset.weapon = id; t.textContent = GUNS[id]?.label ?? "Buddies";
      if (id === current) t.className = "is-on";
      tabs.append(t);
    }
    page.append(head, stage, info, tabs);
  };
  const open = vi.fn<(id?: string) => void>((id?: string) => {
    if (id && GUNS[id]) current = id;
    if (!page) { page = document.createElement("section"); page.className = "es-col"; document.body.append(page); }
    render();
  });
  (globalThis as unknown as Record<string, unknown>).__aimOpenCollection = open;
  return { open, page: () => page };
}

let stop: (() => void) | null = null;
beforeEach(() => {
  document.documentElement.setAttribute("data-vc-skin", "");
  document.documentElement.setAttribute("data-vc-motion", "off");
});
afterEach(() => {
  stop?.(); stop = null;
  document.body.replaceChildren();
  document.body.className = "";
  for (const a of ["data-vc-skin", "data-vc-motion", "data-vc-cov", "data-vc-col-pick", "style"]) document.documentElement.removeAttribute(a);
  delete (globalThis as unknown as Record<string, unknown>).__aimOpenCollection;
});

describe("collection overview: reading openVaim", () => {
  it("probe needs openVaim's open()", () => {
    expect(probe().ok).toBe(false);
    fakeOpenVaim();
    expect(probe().ok).toBe(true);
  });

  it("scans every weapon tab openVaim renders (skin count, equipped name and render), never buddies", () => {
    const { open, page } = fakeOpenVaim();
    open();
    const data = scan(page()!, open);
    expect(data?.order).toEqual(["ghost", "vandal", "melee", "raygun"]);
    expect(data?.buddies).toBe(true);
    expect(data?.weapons.get("vandal")).toEqual({ id: "vandal", label: "Vandal", skins: 3, skin: "Vandal", src: "/aim-ui/collection/vandal--vandal.webp" });
    expect(data?.weapons.get("ghost")?.skin).toBe("Smite Ghost");
    expect(open).not.toHaveBeenCalledWith("buddies");
  });

  it("returns null when the page has no weapon tabs (openVaim changed): openVaim's page stays as it is", () => {
    const page = document.createElement("section");
    expect(scan(page, () => {})).toBeNull();
  });
});

describe("collection overview: the grid", () => {
  const data = () => {
    const { open, page } = fakeOpenVaim();
    open();
    return scan(page()!, open)!;
  };

  it("lays every VALORANT weapon out by buy-menu category; guns openVaim lacks are locked, unknown new guns still show", () => {
    const view = buildView(document, data(), () => {});
    expect([...view.querySelectorAll(".vc-cov-h")].map((h) => h.textContent)).toEqual([...CATEGORIES.map((c) => c.label), "More", "Buddies", "Arsenal"]);
    const all = CATEGORIES.reduce((n, c) => n + c.weapons.length, 0);
    expect(view.querySelectorAll(".vc-cov-tile[data-weapon]:not(.vc-cov-buddies)").length).toBe(all + 1);
    expect(view.querySelectorAll("button.vc-cov-tile:not(.vc-cov-buddies)").length).toBe(4);
    const locked = view.querySelector<HTMLElement>('.vc-cov-tile[data-weapon="odin"]')!;
    expect(locked.tagName).toBe("DIV");
    expect(locked.getAttribute("aria-disabled")).toBe("true");
    expect(locked.textContent).toContain("Not in openVaim yet");
    expect(view.querySelector('.vc-cov-tile[data-weapon="raygun"] .vc-cov-name')?.textContent).toBe("Ray Gun");
  });

  it("shows the equipped render, skin name (when not the default) and skin count", () => {
    const view = buildView(document, data(), () => {});
    const ghost = view.querySelector('.vc-cov-tile[data-weapon="ghost"]')!;
    expect(ghost.querySelector("img")?.getAttribute("src")).toBe("/aim-ui/collection/ghost--smite-ghost.webp");
    expect(ghost.querySelector(".vc-cov-skin")?.textContent).toBe("Smite Ghost");
    expect(ghost.querySelector(".vc-cov-count")?.textContent).toBe("2");
    expect(view.querySelector('.vc-cov-tile[data-weapon="vandal"] .vc-cov-skin')).toBeNull();
    expect(view.querySelector(".vc-cov-meta")?.textContent).toBe("7 skins4 weapons");
  });

  it("puts openVaim's text in as text, never markup", () => {
    const d = data();
    d.weapons.get("vandal")!.skin = '<img src=x onerror="alert(1)">';
    const view = buildView(document, d, () => {});
    expect(view.querySelector('.vc-cov-tile[data-weapon="vandal"] .vc-cov-skin')?.textContent).toContain("<img");
    expect(view.querySelectorAll("img[onerror]").length).toBe(0);
    expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/hooks/collection-overview.ts"), "utf8")).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/);
  });
});

describe("collection overview: mounted", () => {
  it("covers openVaim's page with the overview when Collection opens; a tile opens openVaim's own detail; back returns", () => {
    const { open, page } = fakeOpenVaim();
    stop = mountCollectionOverview(() => true);
    open();
    stop(); stop = mountCollectionOverview(() => true); // sync now (the page watcher runs in a microtask)
    const html = document.documentElement;
    expect(html.getAttribute("data-vc-cov")).toBe("overview");
    const root = document.getElementById("vc-cov")!;
    expect(root.dataset.mode).toBe("overview");
    root.querySelector<HTMLElement>('.vc-cov-tile[data-weapon="ghost"]')!.click();
    expect(open).toHaveBeenLastCalledWith("ghost");
    expect(html.getAttribute("data-vc-cov")).toBe("detail");
    expect(root.dataset.mode).toBe("detail");
    expect(root.querySelector(".vc-cov-view")).toBeNull(); // motion off: gone at once
    expect(html.style.getPropertyValue("--vc-col-weapon")).toBe('"Ghost"');
    page()!.querySelector<HTMLElement>(".es-col-kicker")!.click();
    expect(html.getAttribute("data-vc-cov")).toBe("overview");
    expect(root.querySelector(".vc-cov-view")).not.toBeNull();
    root.querySelector<HTMLElement>(".vc-cov-back")!.click(); // only visible in detail, harmless here
    expect(html.getAttribute("data-vc-cov")).toBe("overview");
  });

  it("goes away with openVaim's page, and stays off without the skin, in rounds and in the pause dialog", async () => {
    const { open, page } = fakeOpenVaim();
    open();
    let skin = false;
    stop = mountCollectionOverview(() => skin);
    expect(document.getElementById("vc-cov")).toBeNull();
    skin = true;
    document.body.classList.add("al-training-active");
    stop(); stop = mountCollectionOverview(() => skin);
    expect(document.getElementById("vc-cov")).toBeNull();
    document.body.classList.remove("al-training-active");
    stop(); stop = mountCollectionOverview(() => skin);
    expect(document.getElementById("vc-cov")).not.toBeNull();
    page()!.remove();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.getElementById("vc-cov")).toBeNull();
    expect(document.documentElement.hasAttribute("data-vc-cov")).toBe(false);
    // the in-round copy lives in a <dialog>, not straight under body
    const dialog = document.createElement("dialog");
    const inner = document.createElement("section"); inner.className = "es-col";
    dialog.append(inner); document.body.append(dialog);
    stop(); stop = mountCollectionOverview(() => true);
    expect(document.getElementById("vc-cov")).toBeNull();
  });

  it("a failure while switching leaves openVaim's own page showing", () => {
    const { open } = fakeOpenVaim();
    open();
    document.documentElement.setAttribute("data-vc-motion", "full");
    const animate = vi.fn(() => { throw new Error("no animations here"); });
    (HTMLElement.prototype as unknown as Record<string, unknown>).animate = animate;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      stop = mountCollectionOverview(() => true);
      document.querySelector<HTMLElement>('#vc-cov .vc-cov-tile[data-weapon="vandal"]')!.click();
      expect(open).toHaveBeenLastCalledWith("vandal");
      expect(document.documentElement.hasAttribute("data-vc-cov")).toBe(false);
      expect(document.getElementById("vc-cov")).toBeNull();
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).animate;
      warn.mockRestore();
    }
  });

  it("remembers the kind of pick (variant colour, skin, weapon) for the detail's motion", () => {
    const { open, page } = fakeOpenVaim();
    open();
    stop = mountCollectionOverview(() => true);
    const html = document.documentElement;
    const sw = document.createElement("div"); sw.className = "es-col-swatches";
    const b = document.createElement("button"); b.style.setProperty("--sw", "#f2c200"); sw.append(b);
    page()!.append(sw);
    b.click();
    expect(html.getAttribute("data-vc-col-pick")).toBe("variant");
    expect(html.style.getPropertyValue("--vc-col-pick")).toBe("#f2c200");
    page()!.querySelector<HTMLElement>(".es-col-tabs button")!.click();
    expect(html.getAttribute("data-vc-col-pick")).toBe("weapon");
  });
});
