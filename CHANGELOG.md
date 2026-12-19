# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- T3: `packages/replay`: vrfkit runner (SHA-checked child procs, timeout, memory cap, `waiting_for_parser`), DuckDB Parquet ingest, identity + team inference, data-driven calibration, cone engagements, §7 metrics, median/MAD baseline, scoring, top 3 with distinct lessons, template clip lines, WeaknessReport, worker-thread runner. Synthetic tests incl. sign test; golden harness for private replays.
