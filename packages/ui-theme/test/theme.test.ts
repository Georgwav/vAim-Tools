import { describe, expect, it } from "vitest";
import { COLOR, KEYFRAMES, MOTION_CSS, THEME_CSS, TOKENS_CSS, minifyCss } from "../src/index.js";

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
    expect(THEME_CSS.length).toBeLessThan(12_000);
  });
});
