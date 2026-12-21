import { describe, expect, it } from "vitest";
import { CHEVRON, COLOR, KEYFRAMES, KIT_CSS, MOTION_CSS, NOTCH, NOTCH_EDGE, THEME_CSS, TOKENS_CSS, minifyCss } from "../src/index.js";

describe("ui-theme", () => {
  it("exposes every color as a --vc- custom property", () => {
    for (const v of Object.values(COLOR)) expect(TOKENS_CSS).toContain(v);
    expect(TOKENS_CSS).toContain("--vc-navy-2:#16222e");
    expect(TOKENS_CSS).toContain("--vc-coral-d:#d93847");
    expect(TOKENS_CSS).toContain("--vc-paper-dim:");
  });
  it("defines every keyframe it names", () => {
    for (const k of KEYFRAMES) expect(MOTION_CSS).toContain(`@keyframes ${k}{`);
  });
  it("animates only compositor properties", () => {
    const bodies = [...MOTION_CSS.matchAll(/@keyframes [\w-]+\{(.*)\}\n/g)].map((m) => m[1] ?? "");
    expect(bodies.length).toBeGreaterThan(5);
    for (const b of bodies) for (const prop of b.matchAll(/([a-z-]+):/g)) expect(["opacity", "transform", "clip-path"]).toContain(prop[1]);
  });
  it("honours reduced motion and the off level", () => {
    expect(THEME_CSS).toContain("prefers-reduced-motion:reduce");
    expect(THEME_CSS).toContain("html[data-vc-motion=off]");
  });
  it("minifies without breaking calc() or selectors", () => {
    expect(minifyCss("a > b {\n  width: calc(100% - 6px);\n}\n/* x */")).toBe("a>b{width:calc(100% - 6px)}");
    // The button family (CTA, secondary, slot, tab, seg, toggle) roughly doubled the kit; still one small static sheet.
    expect(THEME_CSS.length).toBeLessThan(26_000);
  });

  it("ships the lobby-load button family and keeps the old class names", () => {
    for (const c of [".vc-btn{", ".vc-btn-primary", ".vc-btn-ghost", ".vc-btn-wide", ".vc-icon-btn{", ".vc-card{", ".vc-chip{",
      ".vc-cta", ".vc-btn-text{", ".vc-btn-danger{", ".vc-tab{", ".vc-tabs{", ".vc-seg{", ".vc-toggle{", ".vc-slot{", ".vc-badge{", ".vc-chev{"]) expect(KIT_CSS).toContain(c);
    expect(NOTCH).toContain("var(--vc-n)");
    expect(CHEVRON).toContain("var(--vc-chev)");
    expect(NOTCH_EDGE.split("linear-gradient").length - 1).toBe(6);
  });
  it("plays control entries once, backwards fill only, so hover owns the resting state", () => {
    const entries = [...KIT_CSS.matchAll(/animation:(vc-[\w-]+) [^;}]*/g)].map((m) => m[0]);
    expect(entries.length).toBeGreaterThan(10);
    for (const e of entries) {
      if (e.includes("infinite")) expect(e).toMatch(/vc-(busy|pulse)/);
      else if (!e.includes("vc-pulse")) expect(e).toMatch(/backwards$/);
    }
    for (const k of entries.map((e) => (e.split(" ")[0] ?? "").slice(10))) expect(MOTION_CSS).toContain(`@keyframes ${k}{`);
  });
  it("respects motion levels for control entries", () => {
    expect(KIT_CSS).toContain("html[data-vc-motion=off] :is(.vc-in");
    expect(KIT_CSS).toContain("html[data-vc-motion=reduced] :is(.vc-in");
    expect(KIT_CSS).toMatch(/prefers-reduced-motion:reduce\)\{:is\(\.vc-in/);
  });
});
