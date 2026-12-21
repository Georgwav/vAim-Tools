// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PanelState } from "@vaim-coach/contracts";
import { EMPTY_STATE, createPanel, type PanelView } from "../src/ui/panel-view.js";

const DAY = 86_400_000;
const carry = {
  metric: "xhair_yaw_err" as const,
  template: "pre_aim_map" as const,
  line: "Crosshair placement: better in your last 3 matches, after 40 pre-aim rounds",
  trend: "better" as const,
  recent: 3,
  matches: [12, 12, 11, 9, 8, 8].map((median, i) => ({ at: 1_766_000_000_000 + i * DAY, median, rounds: [0, 0, 5, 20, 0, 15][i] ?? 0 })),
};

let panel: PanelView;
beforeEach(() => {
  panel?.destroy();
  document.head.replaceChildren();
  panel = createPanel(document.body, () => undefined);
});

describe("panel: training → matches", () => {
  it("renders the sentence and a small chart: one bar per match with rounds, one point per match", () => {
    panel.setState(PanelState.parse({ ...EMPTY_STATE, carryOver: [carry] }));
    const card = document.querySelector<HTMLElement>(".vc-panel .vc-carry");
    expect(card?.dataset.trend).toBe("better");
    expect(card?.querySelector("p")?.textContent).toBe(carry.line);
    const svg = card?.querySelector("svg");
    expect(svg?.getAttribute("aria-label")).toBe(carry.line);
    expect(svg?.querySelectorAll("rect.vc-bar")).toHaveLength(3);
    expect(svg?.querySelectorAll("circle.vc-trend")).toHaveLength(6);
    // Up = better: the last (lowest-error) match sits above the first.
    const ys = [...(svg?.querySelectorAll("circle") ?? [])].map((c) => Number(c.getAttribute("cy")));
    expect(ys[5]).toBeLessThan(ys[0] ?? 0);
    expect([...document.querySelectorAll(".vc-panel .vc-psec")].map((h) => h.textContent)).toContain("Training → matches");
  });

  it("shows nothing when there is too little data", () => {
    panel.setState(EMPTY_STATE);
    expect(document.querySelector(".vc-carry")).toBeNull();
    panel.setState({ ...EMPTY_STATE, carryOver: [] });
    expect(document.querySelector(".vc-carry")).toBeNull();
    expect([...document.querySelectorAll(".vc-panel .vc-psec")].map((h) => h.textContent)).not.toContain("Training → matches");
  });

  it("the contract refuses fewer than three matches", () => {
    expect(PanelState.safeParse({ ...EMPTY_STATE, carryOver: [{ ...carry, matches: carry.matches.slice(0, 2) }] }).success).toBe(false);
  });
});
