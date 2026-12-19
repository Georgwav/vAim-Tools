import vm from "node:vm";
import { PageToCoach } from "@vaim-coach/contracts";
import { describe, expect, it } from "vitest";
import { deliverExpression, wrapBundle } from "../inject.js";

function fakePage(origin: string) {
  const sent: string[] = [];
  const window: Record<string, unknown> = {};
  Object.assign(window, {
    top: window,
    location: { origin },
    document: { readyState: "complete" },
    __coach: (s: string) => sent.push(s),
  });
  const ctx = vm.createContext(window);
  (ctx as Record<string, unknown>).window = ctx;
  (ctx as Record<string, unknown>).top = ctx;
  return { ctx, sent };
}

const ORIGIN = "http://localhost:8000";
const bundle = `window.__runs = (window.__runs || 0) + 1; window.__coachReceive = function(m){ window.__got = m; };`;

describe("wrapBundle", () => {
  it("runs once per document in the allowed origin", () => {
    const { ctx } = fakePage(ORIGIN);
    const src = wrapBundle(bundle, { allowedOrigins: [ORIGIN] });
    vm.runInContext(src, ctx);
    vm.runInContext(src, ctx);
    expect(vm.runInContext("window.__runs", ctx)).toBe(1);
  });
  it("does nothing in other origins", () => {
    const { ctx } = fakePage("https://evil.example");
    vm.runInContext(wrapBundle(bundle, { allowedOrigins: [ORIGIN] }), ctx);
    expect(vm.runInContext("window.__runs", ctx)).toBeUndefined();
  });
  it("never throws into the page and reports the error over the binding", () => {
    const { ctx, sent } = fakePage(ORIGIN);
    expect(() => vm.runInContext(wrapBundle(`throw new Error("boom")`, { allowedOrigins: [ORIGIN] }), ctx)).not.toThrow();
    const msg = PageToCoach.parse(JSON.parse(sent[0] ?? ""));
    expect(msg).toMatchObject({ type: "log", level: "error" });
    expect(sent[0]).toContain("boom");
  });
  it("delivers messages to __coachReceive and survives quotes", () => {
    const { ctx } = fakePage(ORIGIN);
    vm.runInContext(wrapBundle(bundle, { allowedOrigins: [ORIGIN] }), ctx);
    const msg = { v: 1, id: "a", type: "panelState", note: `"</script>'\u2028` };
    expect(vm.runInContext(deliverExpression(msg), ctx)).toBe(true);
    expect(JSON.stringify(vm.runInContext("window.__got", ctx))).toBe(JSON.stringify(msg));
  });
});
