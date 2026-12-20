// Bundles Coach for Electron into dist/: main.cjs, preload.cjs, worker.mjs (analysis worker thread),
// mcp.mjs (packages/mcp's stdio server, run by Claude as `vaim-coach.exe mcp.mjs` with ELECTRON_RUN_AS_NODE=1),
// plus the in-page adapter and viewer bundles. Run `pnpm build` at the root first (adapter + viewer).
// DuckDB is native and electron-updater loads lazily, so both stay external (package.json dependencies).
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const common = { bundle: true, platform: "node", target: "node22", logLevel: "warning", legalComments: "none", minify: process.argv.includes("--minify") };
mkdirSync("dist", { recursive: true });

await build({
  ...common,
  entryPoints: ["src/main/electron-main.ts"],
  outfile: "dist/main.cjs",
  format: "cjs",
  external: ["electron", "@duckdb/node-api", "electron-updater"],
  // Some sources use import.meta.url; in the CJS bundle it is this file's URL.
  define: { "import.meta.url": "__coach_import_meta_url" },
  banner: { js: 'const __coach_import_meta_url = require("node:url").pathToFileURL(__filename).href;' },
});
await build({ ...common, entryPoints: ["src/main/preload.ts"], outfile: "dist/preload.cjs", format: "cjs", platform: "browser", external: ["electron"] });
await build({ ...common, entryPoints: ["../../packages/replay/src/worker.ts"], outfile: "dist/worker.mjs", format: "esm" });
// Unpacked (asarUnpack) so plain Node loads it from disk; DuckDB resolves from app.asar.unpacked/node_modules next to it.
await build({
  ...common,
  entryPoints: ["../../packages/mcp/src/main.ts"],
  outfile: "dist/mcp.mjs",
  format: "esm",
  external: ["@duckdb/node-api"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});

// App/installer icon (package.json build.win.icon): the tray's green dot at 256 px, made here so no binary sits in git.
const icon = await build({ ...common, entryPoints: ["src/launcher/trayIcon.ts"], format: "esm", write: false, minify: false });
const { trayIconDataUrl } = await import(`data:text/javascript;base64,${Buffer.from(icon.outputFiles[0].text).toString("base64")}`);
writeFileSync("dist/icon.png", Buffer.from(trayIconDataUrl("green", 256).split(",")[1], "base64"));

copyFileSync("../../packages/adapter-openvaim/dist/adapter.js", "dist/adapter.js");
copyFileSync("../../packages/viewer/dist/viewer.js", "dist/viewer.js");
copyFileSync("../../packages/viewer/dist/pov.js", "dist/pov.js");
