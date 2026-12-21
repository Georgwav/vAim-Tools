import { describe, expect, it } from "vitest";
import { Feature, type FeatureMatrix } from "@vaim-coach/contracts";
import { evaluateMatrix, overall, summaryMarkdown, type CanaryResult } from "../src/verdict.js";
import { pickAsset } from "../src/github.js";

const allOk = (): FeatureMatrix => Object.fromEntries(Feature.options.map((f) => [f, { ok: true, detail: "found" }]));

const result = (matrix: FeatureMatrix): CanaryResult => {
  const verdict = evaluateMatrix(matrix);
  const r: Omit<CanaryResult, "ok"> = {
    startedAt: "2026-12-19T03:17:00.000Z",
    openVaim: { status: verdict.ok ? "pass" : "fail", release: "unkwsr/open-aim@v1.6.2", adapterVersion: "0.1.0", openVaimVersion: "1.6.2", matrix, verdict, screenshot: null, error: null },
    vrfkit: { status: "skipped", release: null, sha256: null, detail: "not configured" },
  };
  return { ok: overall(r), ...r };
};

describe("canary verdict", () => {
  it("is green when every probe passes", () => {
    expect(evaluateMatrix(allOk())).toEqual({ ok: true, failing: [], missing: [] });
    expect(result(allOk()).ok).toBe(true);
  });

  it("goes red when one probe is broken", () => {
    const m = allOk();
    m.playlistsWrite = { ok: false, detail: "playlist store not found" };
    const r = result(m);
    expect(r.ok).toBe(false);
    expect(r.openVaim.verdict?.failing).toEqual([{ feature: "playlistsWrite", detail: "playlist store not found" }]);
    expect(summaryMarkdown(r)).toContain("| playlistsWrite | **fail** | playlist store not found |");
  });

  it("goes red when a feature is not reported at all", () => {
    const m = allOk();
    delete m.updaterTrigger;
    const v = evaluateMatrix(m);
    expect(v.ok).toBe(false);
    expect(v.missing).toEqual(["updaterTrigger"]);
  });

  it("an empty matrix (adapter never started) is red", () => {
    expect(evaluateMatrix({}).missing).toHaveLength(Feature.options.length);
  });

  it("a skipped vrfkit check does not turn the canary red, a failed one does", () => {
    const r = result(allOk());
    expect(overall({ ...r, vrfkit: { ...r.vrfkit, status: "skipped" } })).toBe(true);
    expect(overall({ ...r, vrfkit: { ...r.vrfkit, status: "fail" } })).toBe(false);
  });

  it("escapes pipes in probe details", () => {
    const m = allOk();
    m.panel = { ok: false, detail: "a|b" };
    expect(summaryMarkdown(result(m))).toContain("a\\|b");
  });
});

describe("release asset pick", () => {
  const assets = [
    { name: "openVaim-Setup-1.6.2.exe", browser_download_url: "u1", size: 90 },
    { name: "openVaim-1.6.2-portable.exe", browser_download_url: "u2", size: 80 },
    { name: "latest.yml", browser_download_url: "u3", size: 1 },
  ];
  it("matches case-insensitively and returns null when nothing fits", () => {
    expect(pickAsset(assets, "portable")?.browser_download_url).toBe("u2");
    expect(pickAsset(assets, "\\.zip$")).toBeNull();
  });
  it("default pattern finds the NSIS installer when there is no portable build", () => {
    const only = [{ name: "openVaim-manifest.json", browser_download_url: "m", size: 1 }, { name: "openVaim-Setup.exe", browser_download_url: "s", size: 9 }];
    expect(pickAsset(only, "portable|setup.*\\.exe$")?.browser_download_url).toBe("s");
  });
  it("prefers the largest match", () => {
    expect(pickAsset(assets, "\\.exe$")?.name).toBe("openVaim-Setup-1.6.2.exe");
  });
});
