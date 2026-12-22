# vaim-coach — rules for every agent

Read `ARCHITECTURE.md` first. Your track and the files you own are in `TASKS.md`.

## Hard rules
1. **Never modify openVaim** (vAim, our own build, is the exception: it carries Coach in `resources/coach`, see ARCHITECTURE §1). Not its install, not its `app.asar`, not files in `%APPDATA%\AimTrainer`. All interaction goes through `packages/adapter-openvaim` at runtime.
2. **Only `packages/adapter-openvaim/src/hooks/*` may know openVaim internals** (selectors, storage keys, window globals, IPC names). Every hook exports `probe(): {ok, detail}`. A failing probe disables that feature. It never throws into the game.
3. **Contracts are law.** Types come from `packages/contracts` (zod). Parse at every boundary: bridge messages, Local API, MCP, DuckDB reads, files. Changing a contract = its own PR, done first, all tracks rebase.
4. **No LLM in the analysis path.** Detection, metrics, scoring and clip text are deterministic code + templates. Claude only reads the WeaknessReport.
5. **Isolation.** vrfkit runs as a child process with a timeout. Analysis runs in a worker thread. MCP is its own process. A crash anywhere must not take down openVaim or Coach.
6. **Game performance first.** Nothing heavy runs in the openVaim page. Nothing runs while the pointer is locked in a round.
7. **Writes into openVaim are prefixed `AI · `, validated, logged and undoable.** Never edit or delete the user's own drills or playlists.
8. **Local only.** Never upload replays, Parquet or derived data. Never redistribute openVaim map/game files (not MIT). Load them from the user's install at runtime.
9. **Tests with temp profiles.** Anything that launches openVaim sets `AIM_PROFILE` to a temp dir. Never use the real profile in tests.
10. **No test data or personal files in git.** The repo is public: replays, expected JSON, snapshots, `identity.json` and parser packs stay local (`fixtures/` is git-ignored). Tests that need them skip when they are missing; small synthetic data lives inline in test code.

## Conventions
- pnpm workspaces, TypeScript strict, Node 24, vitest, esbuild for the in-page bundle (IIFE, zero deps).
- Logs: `%APPDATA%\VaimCoach\logs\<process>.log`, JSON lines, rotate at 5 MB.
- Config: `%APPDATA%\VaimCoach\config.json` (Riot ID, thresholds, weights), parsed with zod. Defaults live in `contracts`.
- Every package: `pnpm test` green before merge. `replay` must also pass the golden tests.
- Windows is the target (openVaim + VALORANT are Windows-only). Build and test on Windows.

## Definition of done (any task)
Typed against contracts · tests pass · failure paths logged and degrade gracefully · no new openVaim knowledge outside `hooks/` · short note added to `CHANGELOG.md`.

## Repo mechanics (T0)
- `pnpm install`, then `pnpm check` (= `typecheck` + `lint` + `test`). `pnpm build` builds what has a build script (the adapter bundle → `packages/adapter-openvaim/dist/adapter.js`).
- Packages export TypeScript source (`"exports": "./src/index.ts"`), resolved with `moduleResolution: Bundler`. Apps and in-page code are bundled with esbuild; nothing is published.
- Import contracts as `import { … } from "@vaim-coach/contracts"`. Add `"@vaim-coach/contracts": "workspace:*"` to a new package.
- Tests live in `<pkg>/test/**/*.test.ts` (or next to source as `*.test.ts`). One root vitest run covers all packages.
- Contract map: `common` (ids, ProbeResult, ErrorBody, `AI · ` prefix) · `metrics` · `config` (CoachConfig + `DEFAULT_CONFIG` + `parseConfig`) · `replay` (Replay, Engagement, Clip, WeaknessReport, `estimateTokens`) · `trainer` (Drill/AiDrill mirroring openVaim `scenario-format.md`, Playlist, RoundResult, templates, UndoSnapshot) · `track` (viewer data) · `bridge` (PageToCoach / CoachToPage, FeatureMatrix) · `mcp` (`MCP_TOOLS` input/output per §10 tool) · `api` (api.json, Local API paths, InboxItem, app paths, log line).
- Coach app (Phase 4): `apps/coach/src/app` wires every track (`startCoach`, Electron-free, e2e-tested); `src/main` is the Electron shell. `pnpm --filter @vaim-coach/coach run dist` builds the installer into `apps/coach/release/`. First run is zero-touch: Coach finds the PUUID in VALORANT's `Saved\Config\<puuid>-<region>` folders (else its logs) among the match players and saves `identity.json`, and installs the newest published `parser-*` release (vrfkit + tools + embedded Python, every file SHA-checked) into `parser/` with `parser/pack.json`. Both files can also be written by hand. Parser packs are built by `release.yml` (workflow_dispatch, `vrfkit_tag`) as drafts; the canary publishes them.
- Coach inside vAim: `pnpm --filter @vaim-coach/coach run embed` → `apps/coach/embed/`; `electron smoke/embed.cjs` (in `apps/coach`) runs it. vAim pins a commit of this repo in its `scripts/coach-version.json`; bump it there to ship a change.
- The Local API is `POST /v1/rpc/<tool>` for every `MCP_TOOLS` entry, plus `GET /v1/health`, with `Authorization: Bearer <token>`.

## Fixtures (local only, `fixtures/` is git-ignored)
- `fixtures/replays/<matchId>.vrf`: your own replays, copied from `%LOCALAPPDATA%\VALORANT\Saved\Demos` before Act end.
- `fixtures/expected/<matchId>.private.json`: `{ riotId, subject, gameBuild, knownKill: { round, tRoundMs, victimAgent, crosshair } }`. `subject` is your account PUUID (replays carry PUUIDs, not Riot IDs). `knownKill` drives the sign test (§6). Run with `VAIM_PARSER_PACK=<pack.json> pnpm --filter @vaim-coach/replay test:golden`; the first run writes `<matchId>.report.private.json` to review and keep.
- Adapter tests use a made-up openVaim lobby inline in `packages/adapter-openvaim/test/fixtures/game.ts`; replay unit tests build synthetic matches in code (`packages/replay/test/synth.ts`).
- Keep repo additions lean: no extra README/notes files. Docs live in `CLAUDE.md`, `ARCHITECTURE.md`, `TASKS.md`; changes get one line in `CHANGELOG.md`.
