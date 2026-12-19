# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- Contracts: `DrillType` adds upstream's `aim` and `moment`.
- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- Contracts: `deleteAiItem` carries `targetId`; its envelope `id` is only the request id.
