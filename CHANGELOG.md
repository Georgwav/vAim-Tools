# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- T6: viewer. `packages/viewer` (Canvas2D minimap, dots + view cone, aim ray vs head ray with left/low text, timeline ticks with top 3 red, J/K, loop, 0.25/0.5/1×, mark reviewed + note; IIFE bundle `dist/viewer.js`) and `apps/coach/src/viewer` (replay data → `ClipTrack`, valorant-api minimap cache with offline fallback, `ViewerService` with `ViewerDb`/`ViewerSource`/`ViewerWindow` ports for integration).
