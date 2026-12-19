/** T8 Canary (ARCHITECTURE §11). The CLI entry is src/cli.ts, bundled to dist/canary.mjs. */
export { evaluateMatrix, overall, summaryMarkdown, REQUIRED_FEATURES, type CanaryResult, type ProbeVerdict } from "./verdict.js";
export { collectFeatures, freePort, killTree, launchWithDebugPort, type ProbeRunResult } from "./probe-run.js";
export { latestRelease, pickAsset, type Release, type ReleaseAsset } from "./github.js";
export { checkVrfkit, sha256File } from "./vrfkit.js";
export { buildManifest, type ParserPackManifest } from "./parser-pack.js";
