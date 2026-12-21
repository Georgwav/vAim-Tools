import { describe, expect, it } from "vitest";
import {
  CHEVRON, COLOR, DECOR_CSS, DECOR_KEYFRAMES, DECOR_MOTION_CSS, KEYFRAMES, KIT_CSS, MOTION_CSS, NOTCH, NOTCH_EDGE, THEME_CSS, THEME_FULL_CSS, TOKENS_CSS,
  choreograph, cueOf, minifyCss,
} from "../src/index.js";
import { FONTS_CSS } from "../src/fonts.js";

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

  it("defines the decor keyframes, compositor-only, and ships them only in THEME_FULL_CSS", () => {
    for (const k of DECOR_KEYFRAMES) expect(DECOR_MOTION_CSS).toContain(`@keyframes ${k}{`);
    const bodies = [...DECOR_MOTION_CSS.matchAll(/@keyframes [\w-]+\{(.*)\}\n/g)].map((m) => m[1] ?? "");
    expect(bodies.length).toBe(DECOR_KEYFRAMES.length);
    for (const b of bodies) for (const prop of b.matchAll(/([a-z-]+):/g)) expect(["opacity", "transform", "clip-path"]).toContain(prop[1]);
    expect(THEME_CSS).not.toContain("@keyframes vc-diag");
    expect(THEME_FULL_CSS.startsWith(THEME_CSS)).toBe(true);
    expect(THEME_FULL_CSS).toContain("@keyframes vc-diag");
  });
  it("decor entries are one-shot and honour motion levels", () => {
    const entries = [...DECOR_CSS.matchAll(/animation:(vc-[\w-]+) [^;}]*/g)].map((m) => m[0]);
    expect(entries.length).toBeGreaterThan(20);
    for (const e of entries) {
      expect(e).not.toContain("infinite");
      expect(e).toMatch(/(backwards|both)$/);
      const k = (e.split(" ")[0] ?? "").slice(10);
      expect(MOTION_CSS + DECOR_MOTION_CSS).toContain(`@keyframes ${k}{`);
    }
    expect(DECOR_CSS).toContain("html[data-vc-motion=off]");
    expect(DECOR_CSS).toContain("prefers-reduced-motion:reduce");
  });
  it("ships the v2 vocabulary", () => {
    for (const c of [".vc-shard{", ".vc-trace{", ".vc-ruler{", ".vc-edge-label{", ".vc-corners", ".vc-frame2", ".vc-stripe-block{", ".vc-glint",
      ".vc-mark{", ".vc-hex{", ".vc-panel{", ".vc-stat{", ".vc-levels{", ".vc-swatch{", ".vc-display{", ".vc-blackletter{", ".vc-p-frame", ".vc-p-fill", ".vc-p-label", ".vc-p-flash", ".vc-p-stripes"])
      expect(DECOR_CSS).toContain(c);
    expect(TOKENS_CSS).toContain("--vc-display:");
    expect(TOKENS_CSS).toContain("--vc-accent:");
    expect(TOKENS_CSS).toContain("--vc-font-cond:");
    expect(THEME_FULL_CSS.length).toBeLessThan(44_000);
  });
  it("inlines fonts as data: URLs only (openVaim and the viewer CSP allow no network)", () => {
    expect(FONTS_CSS).not.toMatch(/https?:/i);
    expect(FONTS_CSS).not.toMatch(/url\((?!data:font\/woff2;base64,)/);
    expect(FONTS_CSS.match(/@font-face/g)?.length).toBe(5);
    for (const f of ["Big Shoulders Display", "Barlow", "Barlow Semi Condensed", "Pirata One"]) expect(FONTS_CSS).toContain(`font-family:"${f}"`);
    expect(FONTS_CSS.length).toBeLessThan(120 * 1024);
    expect(THEME_CSS).not.toContain("@font-face");
  });
  it("resolves choreography cues", () => {
    const cues = { art: 380, cta: 1800 };
    expect(cueOf("250", 0)).toBe(250);
    expect(cueOf("art", 0, { cues })).toBe(380);
    expect(cueOf("art+120", 0, { cues })).toBe(500);
    expect(cueOf("cta-100", 0, { cues })).toBe(1700);
    expect(cueOf("", 400, { stagger: 70 })).toBe(470);
    expect(cueOf("nope", 400)).toBe(450);
  });
  it("choreograph cues every element and restarts it", () => {
    const mk = (vc: string) => {
      const classes = new Set<string>(["vc-in"]);
      const style = new Map<string, string>();
      return {
        dataset: { vc }, offsetWidth: 1,
        classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), has: (c: string) => classes.has(c) },
        style: { setProperty: (k: string, v: string) => style.set(k, v) },
        _style: style, _classes: classes,
      };
    };
    const els = [mk("0"), mk(""), mk("cta"), mk("")];
    const root = { querySelectorAll: () => els } as unknown as ParentNode;
    const r = choreograph(root, { cues: { cta: 900 }, stagger: 40 });
    expect(r).toEqual({ count: 4, last: 940 });
    expect(els.map((e) => e._style.get("--vc-at"))).toEqual(["0ms", "40ms", "900ms", "940ms"]);
    for (const e of els) expect(e._classes.has("vc-in")).toBe(true);
  });
});
