# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- T8: `tools/canary` (CDP probe run of the adapter against the latest openVaim with a temp `AIM_PROFILE`, vrfkit start check, parser-pack manifest), nightly `canary.yml` (plus a 4-hourly new-upstream-release watch) that opens a `canary-hold` issue when red, and `release.yml` (Coach `v*` tags and parser packs as drafts, published only while the canary is green).
