# Changelog

Every task adds a short note here (CLAUDE.md, definition of done).

## Unreleased

- T0: pnpm monorepo (strict TS, vitest, esbuild, eslint), `packages/contracts` with every schema from ARCHITECTURE §3/§7/§10 and default config, Windows CI test workflow, canary workflow stub, `fixtures/` layout (git-ignored, documented in CLAUDE.md). Drill schema mirrors openVaim `docs/scenario-format.md` @ 26b770e.
- Contracts: `deleteAiItem` carries `targetId`; its envelope `id` is only the request id.
- T2: `adapter-openvaim` hooks with probes for every Feature (lobby button + badge, panel, round history, playlists read/write/start, drills read/write, updater trigger, pointer-lock sleep); bridge runtime on `window.__coachReceive` acks every message; in-page bundle ~21 KB without zod (page checks shapes, Coach parses with zod).
