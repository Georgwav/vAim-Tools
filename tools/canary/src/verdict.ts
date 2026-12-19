import { Feature, type FeatureMatrix } from "@vaim-coach/contracts";

/** Every feature the adapter can provide. The canary is green only when all of them probe ok. */
export const REQUIRED_FEATURES: readonly Feature[] = Feature.options;

export interface ProbeVerdict {
  ok: boolean;
  failing: { feature: Feature; detail: string }[];
  /** Required features the adapter did not report at all (no hook, or the adapter never started). */
  missing: Feature[];
}

export function evaluateMatrix(matrix: FeatureMatrix, required: readonly Feature[] = REQUIRED_FEATURES): ProbeVerdict {
  const failing: ProbeVerdict["failing"] = [];
  const missing: Feature[] = [];
  for (const feature of required) {
    const r = matrix[feature];
    if (!r) missing.push(feature);
    else if (!r.ok) failing.push({ feature, detail: r.detail });
  }
  return { ok: failing.length === 0 && missing.length === 0, failing, missing };
}

export type CheckStatus = "pass" | "fail" | "skipped";

export interface CanaryResult {
  ok: boolean;
  startedAt: string;
  openVaim: {
    status: CheckStatus;
    release: string | null;
    adapterVersion: string | null;
    openVaimVersion: string | null;
    matrix: FeatureMatrix;
    verdict: ProbeVerdict | null;
    screenshot: string | null;
    error: string | null;
  };
  vrfkit: { status: CheckStatus; release: string | null; sha256: string | null; detail: string };
}

/** Red if any check failed. A skipped check (not configured) does not turn the canary red. */
export function overall(r: Omit<CanaryResult, "ok">): boolean {
  return r.openVaim.status !== "fail" && r.vrfkit.status !== "fail";
}

const icon = (s: CheckStatus) => (s === "pass" ? "✅" : s === "fail" ? "❌" : "⏭️");

/** Markdown for the job summary and the hold issue. Deterministic template, no LLM (rule 4). */
export function summaryMarkdown(r: CanaryResult): string {
  const o = r.openVaim;
  const lines = [
    `## Canary ${r.ok ? "green" : "red"} (${r.startedAt})`,
    "",
    `${icon(o.status)} **openVaim** ${o.release ?? "(local build)"}, openVaim ${o.openVaimVersion ?? "?"}, adapter ${o.adapterVersion ?? "?"}`,
  ];
  if (o.error) lines.push("", `Error: ${o.error}`);
  if (o.verdict) {
    lines.push("", "| Feature | Probe | Detail |", "|---|---|---|");
    for (const f of REQUIRED_FEATURES) {
      const p = o.matrix[f];
      const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
      lines.push(`| ${f} | ${p ? (p.ok ? "ok" : "**fail**") : "**missing**"} | ${cell(p?.detail ?? "not reported")} |`);
    }
  }
  lines.push("", `${icon(r.vrfkit.status)} **vrfkit** ${r.vrfkit.release ?? ""} ${r.vrfkit.sha256 ? `sha256 \`${r.vrfkit.sha256}\`` : ""}: ${r.vrfkit.detail}`);
  return lines.join("\n") + "\n";
}
