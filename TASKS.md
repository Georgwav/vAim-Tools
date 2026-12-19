# vaim-coach — parallel build plan

## Step 0 — 30-second check on your PC (before any code)
Close openVaim, then run in PowerShell. The default per-user path is below. If yours differs, right-click the openVaim shortcut → Open file location:
```
& "$env:LOCALAPPDATA\Programs\openVaim\openVaim.exe" --remote-debugging-port=9333
```
Then open `http://127.0.0.1:9333/json` in a browser. If you see a page with `localhost:8000` in it, injection works and we go with Plan A. If not → use Plan B (fork) from `ARCHITECTURE.md` §1.

## Phase 1 — serial (1 agent): T0 Foundation
- pnpm monorepo, all package folders, strict TS, vitest, esbuild, lint.
- `packages/contracts`: every schema from ARCHITECTURE §3/§7/§10, plus default config (thresholds, weights).
- CI: test workflow on windows-latest. Canary workflow stub.
- `fixtures/` layout + README on adding your own `.vrf` files.
- **Done when:** `pnpm test` is green and every other track can import `contracts`.

## Phase 2 — parallel (separate git worktrees, one agent each)

| Track | Owns | Goal | Done when |
|---|---|---|---|
| **T1 Launcher + Bridge** | `apps/coach/src/launcher`, `bridge` | Find openVaim, spawn with a random debug port, CDP attach, inject bundle, `__coach` binding, re-attach after openVaim update (§4.4), Shift kill switch, tray icon | Launches openVaim with a temp profile, injects a test script, survives a simulated relaunch |
| **T2 Adapter** | `packages/adapter-openvaim` | Hooks + probes: lobby button + badge, panel, read round history/results, write playlist + drill, trigger openVaim updater, pointer-lock sleep | Feature matrix reported. Each hook has a probe + test against a saved DOM/storage snapshot |
| **T3 Replay core** | `packages/replay` | vrfkit runner (child proc, timeout, SHA-checked binary), ingest, identity, calibration, engagements, metrics, baseline, scoring, top 3, WeaknessReport | Golden tests pass on ≥3 of your replays. Sign test on a known kill. Report ≤ ~600 tokens |
| **T4 Drills + Warmups** | `packages/drills` | Templates weakness→drill, "in-game gap" warmup, validator mirroring `scenario-format.md`, `AI · ` naming, undo snapshot | Generated drills pass openVaim's `build-scenarios --check` rules in tests |
| **T5 Local API + Data** | `apps/coach/src/api`, `db` | DuckDB schema, Local API (port + token in `api.json`), inbox processing, Demos folder watcher (auto-convert) | API contract tests green. Inbox applies queued writes on start |

## Phase 3 — parallel, after T0 + T5 API shape
| Track | Owns | Goal | Done when |
|---|---|---|---|
| **T6 Viewer** | `packages/viewer`, `apps/coach/src/viewer` | 2D minimap, dots + view cone, aim ray vs head ray, timeline ticks, top 3 red, J/K, loop, speed, mark reviewed + note | Plays a fixture replay, jumps to each top clip |
| **T7 MCP** | `packages/mcp` | Tools from §10. Read-only DB + inbox fallback | Works from Claude Code with Coach running and with it closed |
| **T8 Release + Canary** | `.github/`, `tools/canary` | electron-updater releases, parser pack, nightly canary vs latest openVaim + vrfkit, hold channel on failure | Canary goes red when a probe is deliberately broken |

## Phase 4 — integration (1 agent)
End-to-end: drop `.vrf` → badge shows 3 → Watch opens viewer at clip → Train this creates `AI · ` drill → `create_warmup` via MCP → playlist appears in the openVaim lobby → "Update all" path tested.

## v2 backlog
Line-of-sight raycast · map alignment · 3D POV viewer · "Train this clip" from a real duel · trainer-vs-match gap chart.

## Shared files
`package.json`, `pnpm-lock.yaml`, root configs and `apps/coach/src/index.ts` / `apps/coach/package.json` are shared. Keep changes there minimal and rebase often. Contract changes go in their own PR first (CLAUDE.md rule 3).
