# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- T5: DuckDB data layer (`apps/coach/src/db`: schema v1, contract-parsed reads, review-safe re-analysis, undo snapshots), Local API (`POST /v1/rpc/<tool>` + `GET /v1/health` on 127.0.0.1, token in `api.json`, Host/Origin guard), inbox replay on start (ordered, idempotent, retries while openVaim is detached), Demos folder watcher with settle + content-hash dedup. Other tracks plug in via `CoachServices` (`apps/coach/src/api/services.ts`).
