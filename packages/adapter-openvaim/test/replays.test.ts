// @vitest-environment happy-dom
// @vitest-environment-options { "url": "http://localhost:8000/aim" }
/* eslint-disable @typescript-eslint/no-non-null-assertion -- test lookups on a screen we just built */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BRIDGE_PROTOCOL, CoachToPage, MatchSummary, PageToCoach } from "@vaim-coach/contracts";
import { createRuntime, type Runtime } from "../src/runtime.js";
import { ensureTab, HOME_TABS, replaysHome } from "../src/hooks/replays-home.js";
import { createReplays, EMPTY_TEXT, relTime, REPLAYS_INTRO_MS, STAGGER_CAP, type ReplaysView } from "../src/ui/replays-view.js";
import { REPLAYS_STYLE_ID } from "../src/ui/replays-styles.js";
import { THEME_STYLE_ID } from "../src/theme.js";
import { installGame } from "./fixtures/game.js";

const NOW = Date.UTC(2026, 11, 21, 18, 0, 0);
const H = 3600_000;
/** Made-up matches, newest first, like Coach sends them. */
const match = (i: number, over: Partial<MatchSummary> = {}): MatchSummary => MatchSummary.parse({
  matchId: `m${i}`, map: ["Ascent", "Bind", "Haven"][i % 3], mapImage: i % 2 ? `https://img.test/map${i}.png` : null,
  mode: "Competitive", playedAt: NOW - i * 5 * H, score: i % 2 ? "13-9" : "8-13", result: i % 2 ? "win" : "loss",
  agent: "Jett", rounds: 22, mistakes: i % 4, unreviewed: i % 3 === 0 ? i % 4 : 0, status: "ready", ...over,
});
const LIST = [match(0), match(1), match(2), match(3), match(4, { status: "analyzing" }), match(5, { status: "failed", result: null })];

const ids = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(".vc-rp-card")]
  .filter((c) => !c.hidden).sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((c) => c.dataset.match);
const opt = (root: ParentNode, filter: string, key: string) => root.querySelector<HTMLButtonElement>(`[data-filter=${filter}] [data-key="${key}"]`)!;

describe("replays view", () => {
  let view: ReplaysView;
  let watched: string[];
  let closed: number;
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date", "setTimeout", "clearTimeout"] });
    document.head.replaceChildren();
    document.body.replaceChildren();
    watched = []; closed = 0;
    view = createReplays(document.body, { onWatch: (id) => watched.push(id), onClose: () => closed++ });
  });
  afterEach(() => { view.destroy(); vi.useRealTimers(); });

  it("adds the theme and its styles once, stays closed and empty until opened", () => {
    createReplays(document.body, { onWatch: () => {}, onClose: () => {} }).destroy();
    expect(document.querySelectorAll(`#${THEME_STYLE_ID}`)).toHaveLength(1);
    expect(document.querySelectorAll(`#${REPLAYS_STYLE_ID}`)).toHaveLength(1);
    expect(view.element.hidden).toBe(true);
    expect(view.element.classList.contains("vc-root")).toBe(true);
    expect(view.element.getAttribute("role")).not.toBe("dialog"); // the game-dialog watcher must not close it
  });

  it("shows a loading state before the first list, then the cards", () => {
    view.show(48);
    expect(view.element.style.getPropertyValue("--vc-rp-top")).toBe("48px");
    expect(view.element.querySelectorAll(".vc-rp-skel").length).toBeGreaterThan(0);
    view.setMatches(LIST);
    expect(view.element.querySelectorAll(".vc-rp-skel")).toHaveLength(0);
    expect(view.element.querySelectorAll(".vc-rp-card")).toHaveLength(6);
  });

  it("renders each match as text only: map, mode, result, score, agent, time, mistakes", () => {
    view.setMatches([match(3, { map: "<b>Ascent</b>" }), match(1)]);
    expect(view.element.querySelector(".vc-rp-card")).toBeNull(); // nothing renders while closed
    view.show();
    const [a, b] = view.element.querySelectorAll<HTMLElement>(".vc-rp-card");
    expect(a!.querySelector(".vc-rp-map")!.textContent).toBe("<b>Ascent</b>");
    expect(a!.querySelector(".vc-rp-map b")).toBeNull();
    expect(a!.querySelector(".vc-rp-res")!.textContent).toBe("Victory");
    expect(a!.dataset.result).toBe("win");
    expect(a!.querySelector(".vc-rp-score")!.textContent).toBe("13-9");
    expect(a!.querySelector(".vc-rp-mode")!.textContent).toBe("Competitive");
    expect(a!.querySelector(".vc-rp-when")!.textContent).toBe("15h ago");
    expect(a!.querySelector(".vc-rp-chip")!.textContent).toBe("3 mistakes · 3 new");
    expect(a!.querySelector(".vc-rp-chip")!.classList.contains("vc-chip-coral")).toBe(true);
    expect(b!.querySelector(".vc-rp-chip")!.textContent).toBe("1 mistake · reviewed");
    const img = b!.querySelector("img")!;
    expect([img.getAttribute("loading"), img.getAttribute("decoding"), img.getAttribute("src")]).toEqual(["lazy", "async", "https://img.test/map1.png"]);
    img.dispatchEvent(new Event("error"));
    expect(b!.querySelector("img")).toBeNull(); // falls back to the tile
    expect(view.element.querySelector(".vc-rp-sub")!.textContent).toBe("2 matches · 3 new mistakes");
  });

  it("drops non-https art", () => {
    view.show();
    view.setMatches([{ ...match(1), mapImage: "javascript:alert(1)" }]);
    expect(view.element.querySelector("img")).toBeNull();
  });

  it("filters by map, result and new mistakes, and sorts by recent or most mistakes", () => {
    view.show();
    view.setMatches(LIST);
    const root = view.element;
    expect(ids(root)).toEqual(["m0", "m1", "m2", "m3", "m4", "m5"]);
    expect([...root.querySelectorAll("[data-filter=map] button")].map((b) => b.textContent)).toEqual(["All maps", "Ascent", "Bind", "Haven"]);
    opt(root, "map", "Ascent").click();
    expect(ids(root)).toEqual(["m0", "m3"]);
    opt(root, "map", "").click();
    opt(root, "result", "loss").click();
    expect(ids(root)).toEqual(["m0", "m2", "m4"]);
    opt(root, "result", "win").click();
    expect(ids(root)).toEqual(["m1", "m3"]);
    opt(root, "result", "all").click();
    root.querySelector<HTMLButtonElement>(".vc-rp-toggle")!.click();
    expect(ids(root)).toEqual(["m3"]);
    root.querySelector<HTMLButtonElement>(".vc-rp-toggle")!.click();
    opt(root, "sort", "mistakes").click();
    expect(ids(root)).toEqual(["m3", "m2", "m1", "m5", "m0", "m4"]);
    expect(opt(root, "sort", "mistakes").getAttribute("aria-pressed")).toBe("true");
    expect(opt(root, "sort", "recent").getAttribute("aria-pressed")).toBe("false");
    expect(root.querySelector(".vc-rp-count")!.textContent).toBe("6 matches");
  });

  it("shows a clearable note when no match passes the filters", () => {
    view.show();
    view.setMatches([match(1), match(2)]);
    opt(view.element, "map", "Bind").click();
    view.element.querySelector<HTMLButtonElement>(".vc-rp-toggle")!.click();
    const note = view.element.querySelector<HTMLElement>(".vc-rp-empty")!;
    expect(note.hidden).toBe(false);
    [...note.querySelectorAll("button")].find((b) => b.textContent === "Clear filters")!.click();
    expect(note.hidden).toBe(true);
    expect(ids(view.element)).toEqual(["m1", "m2"]);
  });

  it("opens ready matches, disables the rest with their state", () => {
    view.show();
    view.setMatches(LIST);
    const card = (id: string) => view.element.querySelector<HTMLButtonElement>(`[data-match=${id}]`)!;
    card("m1").click();
    expect(watched).toEqual(["m1"]);
    expect(card("m4").disabled).toBe(true);
    expect(card("m4").querySelector(".vc-rp-state")!.textContent).toBe("Analyzing");
    expect(card("m5").querySelector(".vc-rp-state")!.textContent).toBe("Analysis failed");
    card("m4").click();
    expect(watched).toEqual(["m1"]);
  });

  it("shows the empty state", () => {
    view.show();
    view.setMatches([]);
    const note = view.element.querySelector<HTMLElement>(".vc-rp-empty")!;
    expect(note.hidden).toBe(false);
    expect(note.textContent).toContain("No replays yet");
    expect(note.textContent).toContain(EMPTY_TEXT);
    expect(view.element.querySelector<HTMLElement>(".vc-rp-filters")!.hidden).toBe(true);
  });

  it("staggers only the first cards, plays the intro once per open", () => {
    view.setMatches(Array.from({ length: 30 }, (_, i) => match(i)));
    view.show();
    const el = view.element;
    expect(el.dataset.intro).toBe("");
    const stagger = [...el.querySelectorAll<HTMLElement>(".vc-rp-card")].map((c) => Number(c.style.getPropertyValue("--vc-i")));
    expect(Math.max(...stagger)).toBe(STAGGER_CAP);
    vi.advanceTimersByTime(REPLAYS_INTRO_MS);
    expect(el.dataset.intro).toBeUndefined();
    opt(el, "result", "win").click();
    expect(el.dataset.intro).toBeUndefined();
  });

  it("closes on Esc and on Back, and keeps keys from the game", () => {
    const game = vi.fn();
    document.addEventListener("keydown", game);
    view.show();
    view.element.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "w" }));
    expect(game).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(view.isOpen()).toBe(false);
    expect(closed).toBe(1);
    view.show();
    view.element.querySelector<HTMLButtonElement>(".vc-rp-back")!.click();
    expect(view.isOpen()).toBe(false);
    expect(closed).toBe(2);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(closed).toBe(2);
    document.removeEventListener("keydown", game);
  });

  it("says when a match was played", () => {
    expect(relTime(NOW - 30_000, NOW)).toBe("Just now");
    expect(relTime(NOW - 12 * 60_000, NOW)).toBe("12m ago");
    expect(relTime(NOW - 30 * H, NOW)).toBe("Yesterday");
    expect(relTime(NOW - 4 * 24 * H, NOW)).toBe("4d ago");
    expect(relTime(Date.UTC(2026, 11, 4, 12), NOW)).toBe("Dec 4");
    expect(relTime(Date.UTC(2025, 5, 2, 12), NOW)).toBe("Jun 2, 2025");
    expect(relTime(null, NOW)).toBe("");
  });
});

describe("Replays tab and screen in the runtime", () => {
  const sent: PageToCoach[] = [];
  let rt: Runtime | undefined;
  const send = (json: string) => { sent.push(PageToCoach.parse(JSON.parse(json))); return true; };
  const flushAsync = () => new Promise((r) => setTimeout(r, 0));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
  const msg = (type: string, extra: Record<string, unknown> = {}, id = `c-${type}`) => CoachToPage.parse({ ...extra, v: BRIDGE_PROTOCOL, id, type });
  const setLock = (on: boolean) => {
    Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => (on ? document.body : null) });
    document.dispatchEvent(new Event("pointerlockchange"));
  };
  const tab = () => document.querySelector<HTMLButtonElement>(`${HOME_TABS} .vc-replays-tab`);
  const screen = () => document.querySelector<HTMLElement>(".vc-rp");

  beforeEach(async () => {
    rt?.dispose();
    sent.length = 0;
    setLock(false);
    installGame();
    rt = createRuntime({ send });
    await flushAsync();
  });

  it("mounts a Replays tab after the game's own tabs, once, and re-mounts it after a re-render", async () => {
    expect(tab()).not.toBeNull();
    expect(tab()!.classList.contains("hall-tab")).toBe(true);
    expect(document.querySelector(HOME_TABS)!.lastElementChild).toBe(tab());
    ensureTab();
    expect(document.querySelectorAll(".vc-replays-tab")).toHaveLength(1);
    expect(replaysHome.probe()).toMatchObject({ ok: true, detail: "Replays tab in the home tabs" });
    document.querySelector(".hall-topnav")!.replaceChildren(Object.assign(document.createElement("nav"), { className: "hall-tabs" }));
    await flushAsync();
    await frame();
    expect(tab()).not.toBeNull();
  });

  it("opens on click: posts replaysOpened, shows the last matchList, renders a new one, and acks it", async () => {
    await rt!.receive(msg("matchList", { matches: LIST }));
    expect(sent.find((m) => m.type === "ack" && m.id === "c-matchList")).toMatchObject({ ok: true });
    expect(tab()!.querySelector(".vc-rt-n")!.textContent).toBe("1");
    tab()!.click();
    expect(sent.some((m) => m.type === "replaysOpened")).toBe(true);
    expect(screen()!.hidden).toBe(false);
    expect(tab()!.classList.contains("is-active")).toBe(true);
    expect(document.documentElement.hasAttribute("data-vc-replays")).toBe(true);
    expect(screen()!.querySelectorAll(".vc-rp-card")).toHaveLength(6);
    await rt!.receive(msg("matchList", { matches: [match(7), ...LIST] }, "c-2"));
    expect(screen()!.querySelectorAll(".vc-rp-card")).toHaveLength(7);
  });

  it("a ready card asks Coach to open the match player over the page", async () => {
    await rt!.receive(msg("matchList", { matches: LIST }));
    tab()!.click();
    screen()!.querySelector<HTMLButtonElement>("[data-match=m1]")!.click();
    const watch = sent.find((m) => m.type === "watchMatch") as Extract<PageToCoach, { type: "watchMatch" }>;
    expect(watch).toMatchObject({ matchId: "m1", over: { x: expect.any(Number), width: expect.any(Number) } });
    screen()!.querySelector<HTMLButtonElement>("[data-match=m4]")!.click();
    expect(sent.filter((m) => m.type === "watchMatch")).toHaveLength(1);
  });

  it("closes when a round starts or the pointer locks, and back to home on a game tab", async () => {
    tab()!.click();
    expect(screen()!.hidden).toBe(false);
    setLock(true);
    expect(screen()!.hidden).toBe(true);
    expect(tab()!.classList.contains("is-active")).toBe(false);
    expect(document.documentElement.hasAttribute("data-vc-replays")).toBe(false);
    setLock(false);
    tab()!.click();
    document.body.classList.add("al-training-active");
    await flushAsync();
    expect(screen()!.hidden).toBe(true);
    tab()!.click(); // not during a round
    expect(screen()!.hidden).toBe(true);
    document.body.classList.remove("al-training-active");
    await flushAsync();
    tab()!.click();
    expect(screen()!.hidden).toBe(false);
    document.querySelector<HTMLButtonElement>(".hall-tab:not(.vc-replays-tab)")!.click();
    expect(screen()!.hidden).toBe(true);
  });

  it("does not render a matchList while closed (nothing heavy during a round)", async () => {
    tab()!.click();
    screen()!.querySelector<HTMLButtonElement>(".vc-rp-back")!.click();
    setLock(true);
    await rt!.receive(msg("matchList", { matches: LIST }));
    expect(screen()!.querySelectorAll(".vc-rp-card")).toHaveLength(0);
    setLock(false);
    tab()!.click();
    expect(screen()!.querySelectorAll(".vc-rp-card")).toHaveLength(6);
  });

  it("rejects a bad matchList", async () => {
    await rt!.receive({ v: BRIDGE_PROTOCOL, id: "c-bad", type: "matchList", matches: [{ matchId: "" }] });
    expect(sent.find((m) => m.type === "ack" && m.id === "c-bad")).toMatchObject({ ok: false, error: expect.stringContaining("matches") });
  });
});
