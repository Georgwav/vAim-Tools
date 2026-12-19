# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- Contracts: `DrillType` adds upstream's `aim` and `moment`.
- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- T8: `tools/canary` (CDP probe run of the adapter against the latest openVaim with a temp `AIM_PROFILE`, vrfkit start check, parser-pack manifest), nightly `canary.yml` (plus a 4-hourly new-upstream-release watch) that opens a `canary-hold` issue when red, and `release.yml` (Coach `v*` tags and parser packs as drafts, published only while the canary is green).
- T3: `packages/replay`: vrfkit runner (SHA-checked child procs, timeout, memory cap, `waiting_for_parser`), DuckDB Parquet ingest, identity + team inference, data-driven calibration, cone engagements, §7 metrics, median/MAD baseline, scoring, top 3 with distinct lessons, template clip lines, WeaknessReport, worker-thread runner. Synthetic tests incl. sign test; golden harness for private replays.
- T5: DuckDB data layer (`apps/coach/src/db`: schema v1, contract-parsed reads, review-safe re-analysis, undo snapshots), Local API (`POST /v1/rpc/<tool>` + `GET /v1/health` on 127.0.0.1, token in `api.json`, Host/Origin guard), inbox replay on start (ordered, idempotent, retries while openVaim is detached), Demos folder watcher with settle + content-hash dedup. Other tracks plug in via `CoachServices` (`apps/coach/src/api/services.ts`).
- T7: `packages/mcp` stdio MCP server (`pnpm build` → `packages/mcp/dist/server.mjs`; `claude mcp add vaim-coach -- node <repo>/packages/mcp/dist/server.mjs`). Every `MCP_TOOLS` entry forwards to the Local API; with Coach down, reads open `coach.duckdb` read-only per call through Coach's own `Operations`, writes queue to `inbox/` (also when openVaim is detached). `apps/coach` exports `./data` for it.
- T1: launcher (find openVaim, random 127.0.0.1 debug port, Shift/`--vanilla` kill switch, graceful re-hook after openVaim's quick-update relaunch, tray model) and CDP bridge (inject into current + new documents with origin/once guards, `__coach` binding, request/ack over the bridge contracts). E2E tests use a real headless Chromium as stand-in openVaim with a temp `AIM_PROFILE`.
- Contracts: `deleteAiItem` carries `targetId`; its envelope `id` is only the request id.
- T2: `adapter-openvaim` hooks with probes for every Feature (lobby button + badge, panel, round history, playlists read/write/start, drills read/write, updater trigger, pointer-lock sleep); bridge runtime on `window.__coachReceive` acks every message; in-page bundle ~21 KB without zod (page checks shapes, Coach parses with zod).
- T4: `packages/drills` — weakness→drill templates (6 arena generators + lobby pre-aim/anti-flash picks), "in-game gap" warmup, `AI · ` naming, validator mirroring `build-scenarios.mjs --check` (verified against upstream @ 26b770e with `OPENVAIM_REPO`), undo snapshots.
