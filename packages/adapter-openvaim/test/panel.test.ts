// @vitest-environment happy-dom
/* eslint-disable @typescript-eslint/no-non-null-assertion -- test lookups on a panel we just built */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PanelState } from "@vaim-coach/contracts";
import { ANSWER_MS, createPanel, EMPTY_STATE, INTRO_MS, panelMode, type PanelAction, type PanelMode, type PanelView } from "../src/ui/panel-view.js";
import { CSS, NATIVE_CSS, STYLE_ID } from "../src/ui/styles.js";
import { THEME_STYLE_ID } from "../src/theme.js";

const clip = (i: number, outcome: PanelState["clips"][number]["outcome"] = "lost") => ({
  id: `clip${i}`, round: 7, t_round: "1:23", t_replay_ms: 1000, enemy_agent: "Jett", weapon: "Vandal",
  dominant: "xhair_yaw_err" as const, value: 12, z: 2.4, outcome, line: `R7 1:23 · <b>crosshair</b> 12° left (${i})`,
});
const FULL: PanelState = {
  unreviewed: 2, lastReplay: { matchId: "m1", map: "Ascent", score: "13–11", status: "Analysed" },
  clips: [clip(1), clip(2, "traded"), clip(3, "won")], health: "degraded",
  update: { coach: "available", openVaim: "current", parser: "current" },
};

describe("Coach panel", () => {
  let actions: PanelAction[];
  let panel: PanelView;
  beforeEach(() => {
    vi.useFakeTimers();
    document.head.replaceChildren();
    document.body.replaceChildren();
    actions = [];
    panel = createPanel(document.body, (a) => actions.push(a));
  });
  afterEach(() => { panel.destroy(); vi.useRealTimers(); });

  it("injects the shared theme and its own styles once, inside a .vc-root dialog", () => {
    createPanel(document.body, () => undefined).destroy();
    expect(document.querySelectorAll(`#${THEME_STYLE_ID}`)).toHaveLength(1);
    expect(document.querySelectorAll(`#${STYLE_ID}`)).toHaveLength(1);
    expect(panel.element.classList.contains("vc-root")).toBe(true);
    expect(panel.element.getAttribute("role")).toBe("dialog");
    for (const css of [CSS, NATIVE_CSS]) expect(css).not.toContain("${"); // every short name in the template resolved
  });

  it("renders the empty state", () => {
    expect(panel.element.querySelector(".vc-cp-map")!.textContent).toBe("No match yet");
    expect(panel.element.querySelector(".vc-cp-title")!.textContent).toBe("Coach");
    expect(panel.element.querySelectorAll(".vc-cp-row")).toHaveLength(0);
    expect(panel.element.querySelectorAll(".vc-clip")).toHaveLength(0);
    expect(panel.element.querySelector(".vc-foot")!.textContent).toContain("Everything is up to date");
    expect([...panel.element.querySelectorAll("button")].some((b) => b.textContent === "Update all")).toBe(false);
    expect(EMPTY_STATE.clips).toHaveLength(0);
  });

  it("renders map, score, numbered clips and health from state, with data as text only", () => {
    panel.setState(FULL);
    const el = panel.element;
    expect(el.querySelector(".vc-cp-map")!.textContent).toBe("Ascent");
    
    expect([...el.querySelectorAll(".vc-clip-num")].map((n) => n.textContent)).toEqual(["01", "02", "03"]);
    expect(el.querySelector(".vc-clip-line")!.textContent).toContain("<b>crosshair</b>");
    expect(el.querySelector(".vc-clip-line b")).toBeNull();
    expect(el.querySelector(".vc-dot")!.getAttribute("data-health")).toBe("degraded");
    expect(el.querySelector(".vc-cp-new")!.textContent).toBe("2 new");
    // Stats: to review (2 of 3) and the last score as big numbers.
    expect([...el.querySelectorAll(".vc-cp-stat .vc-stat-num")].map((n) => n.textContent)).toEqual(["2/3", "13–11"]);
    // One weakness row per dominant metric, worst first, with a severity chip from |z|.
    const rows = [...el.querySelectorAll(".vc-cp-row")];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.querySelector("strong")!.textContent).toBe("Crosshair yaw");
    expect(rows[0]!.querySelector(".vc-cp-sev")!.textContent).toBe("mid");
    // Clip slots: metric name and value from the clip, outcome chip.
    expect(el.querySelector(".vc-clip-name")!.textContent).toBe("Crosshair yaw");
    expect(el.querySelector(".vc-clip-val")!.textContent).toBe("12°");
    expect(el.querySelector(".vc-foot")!.textContent).toContain("Coach update available");
  });

  it("sends every action and keeps events away from the game", () => {
    panel.setState(FULL);
    panel.show();
    const outside = vi.fn();
    document.body.addEventListener("click", outside);
    document.body.addEventListener("keydown", outside);
    const btn = (text: string, scope: ParentNode = panel.element) => [...scope.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text)!;
    const second = panel.element.querySelectorAll(".vc-clip")[1]!;
    btn("Watch").click();
    btn("Train this", second).click();
    btn("Train now").click();
    btn("Update all").click();
    panel.element.querySelector<HTMLButtonElement>(".vc-cp-row-btn")!.click();
    panel.element.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "w" }));
    expect(actions).toEqual([
      { type: "watchClip", clipId: "clip1" }, { type: "trainClip", clipId: "clip2" }, { type: "runWarmup" }, { type: "updateAll" },
      { type: "watchClip", clipId: "clip1" },
    ]);
    expect(outside).not.toHaveBeenCalled();
    panel.element.querySelector<HTMLButtonElement>(".vc-close")!.click();
    expect(panel.isOpen()).toBe(false);
  });

  it("plays the intro once per open, not on re-renders, and hides at once", () => {
    const el = panel.element;
    expect(el.hidden).toBe(true);
    panel.show();
    expect(el.hidden).toBe(false);
    expect(el.dataset.intro).toBe("");
    expect(el.classList.contains("vc-in")).toBe(true);
    panel.setState(FULL);
    // Parts are cued by the choreography: the CTA comes last.
    const at = (sel: string) => parseInt(el.querySelector<HTMLElement>(sel)!.style.getPropertyValue("--vc-at"), 10);
    expect(el.querySelector(".vc-cta")!.classList.contains("vc-in")).toBe(true);
    expect(at(".vc-cta")).toBeGreaterThan(at(".vc-clip"));
    expect(at(".vc-clip")).toBeGreaterThan(at(".vc-cp-stat"));
    expect(el.dataset.intro).toBe("");
    vi.advanceTimersByTime(INTRO_MS);
    expect(el.dataset.intro).toBeUndefined();
    panel.setState({ ...FULL, unreviewed: 1 });
    expect(el.dataset.intro).toBeUndefined();
    panel.hide();
    expect(el.hidden).toBe(true);
    expect(el.dataset.state).toBe("closed");
    expect(panel.toggle()).toBe(true);
    expect(el.dataset.intro).toBe("");
    expect(panel.toggle()).toBe(false);
    expect(el.hidden).toBe(true);
    expect(el.dataset.intro).toBeUndefined();
  });
});

describe("Coach screen states, Esc and outside clicks", () => {
  const modes: PanelMode[] = [];
  const opens: boolean[] = [];
  let panel: PanelView;
  const at = (status: string): PanelState => ({ ...EMPTY_STATE, lastReplay: { matchId: "m", map: "Bind", score: "13-4", status } });
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.replaceChildren();
    modes.length = 0; opens.length = 0;
    panel = createPanel(document.body, () => undefined, { mode: (m) => modes.push(m), open: (o) => opens.push(o) });
  });
  afterEach(() => { panel.destroy(); vi.useRealTimers(); });

  it("derives what Coach is doing from the state and the link", () => {
    expect(panelMode(EMPTY_STATE, null)).toBe("connecting");
    expect(panelMode(EMPTY_STATE, false)).toBe("offline");
    expect(panelMode({ ...EMPTY_STATE, health: "down" }, true)).toBe("offline");
    expect(panelMode(EMPTY_STATE, true)).toBe("empty");
    for (const s of ["queued", "converting", "ingesting", "analyzing"]) expect(panelMode(at(s), true)).toBe("analyzing");
    expect(panelMode(at("waiting_for_parser"), true)).toBe("waiting");
    expect(panelMode(at("failed"), true)).toBe("failed");
    expect(panelMode(at("done"), true)).toBe("ready");
  });

  it("says Coach is not running when it does not answer, and recovers when a state arrives", () => {
    expect(panel.mode()).toBe("connecting");
    panel.show();
    panel.awaitAnswer();
    vi.advanceTimersByTime(ANSWER_MS);
    expect(panel.mode()).toBe("offline");
    expect(panel.element.dataset.mode).toBe("offline");
    expect(panel.element.querySelector(".vc-pstatus-text")!.textContent).toBe("Not running");
    panel.setState(at("ingesting"));
    expect(panel.mode()).toBe("analyzing");
    expect([...panel.element.querySelectorAll(".vc-cp-steps li")].map((l) => (l as HTMLElement).dataset.step)).toEqual(["done", "done", "now", "next"]);
    expect(modes).toEqual(["offline", "analyzing"]);
    panel.awaitAnswer();
    panel.setState(at("done")); // an answer in time keeps the link
    vi.advanceTimersByTime(ANSWER_MS);
    expect(panel.mode()).toBe("ready");
  });

  it("closes on Esc before the page sees it, and on a press outside it", () => {
    const page = vi.fn();
    document.addEventListener("keydown", page);
    panel.show();
    expect(opens).toEqual([true]);
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.body.dispatchEvent(esc);
    expect(panel.isOpen()).toBe(false);
    expect(esc.defaultPrevented).toBe(true);
    expect(page).not.toHaveBeenCalled();
    expect(opens).toEqual([true, false]);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(page).toHaveBeenCalledTimes(1); // closed: Esc belongs to the page again
    panel.show();
    const bar = document.createElement("nav");
    document.body.append(bar);
    bar.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(panel.isOpen()).toBe(false);
    document.removeEventListener("keydown", page);
  });
});

describe("panel metric units", () => {
  it("mirror the contract's METRIC_UNITS", async () => {
    const { METRIC_UNITS } = await import("@vaim-coach/contracts");
    const { metricValue } = await import("../src/ui/panel-view.js");
    for (const [m, u] of Object.entries(METRIC_UNITS)) {
      expect(metricValue(m as keyof typeof METRIC_UNITS, 0.5).unit).toBe(u === "deg" ? "°" : u === "ms" ? "ms" : "%");
    }
  });
});
