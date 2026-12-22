# vaim-coach — Architecture

AI coach add-on for openVaim (unkwsr/open-aim). It reads your trainer stats and VALORANT replays, finds weaknesses with math, shows the top 3 clips to review, and builds drills, playlists and warmups. Claude reaches all of it through an MCP server.

---

## 1. Core decision: zero-touch sidecar + runtime injection

**We never modify openVaim's files.** openVaim stays a normal install that updates itself. Our app, **Coach**, is a separate tray app. It launches openVaim and injects our UI at runtime, so it feels like one app.

Why:
- openVaim's updater pulls from `unkwsr/open-aim` releases, checks the SHA-256 and replaces `app.asar`. A patched asar is wiped on every update, and a fork would mean merging and rebuilding every upstream release.
- With injection, upstream updates land the same day and nothing gets merged. If upstream changes something we depend on, only the affected Coach feature turns off. The game keeps working.

**Built into vAim (since 2026-12-22):** our own build, vAim, carries Coach itself, so its players install and start nothing else. The same code runs without the Electron shell: `apps/coach/src/embed/host.ts` is a utility process of the game (crash isolation, below-normal priority), `embed/main.ts` is the thin part in the game's main process (adapter injection, page messages, windows, file picker; no DuckDB there). There is no launcher, CDP, debug port, tray or updater of its own; vAim's updater ships it. Data folder, Local API and the MCP server's name are the same as the separate Coach's, which is closed and uninstalled at the first start (`embed/retire.ts`). The separate app below stays for a normal openVaim install.

**Fallback (Plan B):** fork with a repointed updater plus CI that auto-merges upstream releases. Use it only if upstream blocks injection (see §11).

```
┌─ Coach (Electron tray app, our updater) ───────────────────────────────┐
│  Launcher ── spawns ──► openVaim.exe --remote-debugging-port=<random>  │
│  CDP Bridge ◄── WebSocket (127.0.0.1 only) ──► openVaim renderer       │
│     • injects adapter.js + panel.css into every page                   │
│     • page→Coach: Runtime.addBinding("__coach")                        │
│     • Coach→page: Runtime.evaluate                                     │
│  Local API  127.0.0.1:<port> + token  ◄── MCP server (separate proc)   │
│  Replay Worker ── child proc ──► vrfkit.exe (pinned, SHA-checked)      │
│  Analysis (worker thread) ─► DuckDB  %APPDATA%\VaimCoach\coach.duckdb  │
│  Match player (3D; 2D fallback)                                         │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Verified facts (openVaim @ 26b770e, v1.6.2, 2026-12-19)

Treat these as assumptions. The canary (§10) re-checks them nightly.

| Fact | Where |
|---|---|
| Electron + local server at `localhost:8000`. Its own UI scripts are injected via `executeJavaScript` | `app/main.js` ~1366–1379 |
| Every request except `localhost:8000` is cancelled (`isLocal` checks host **and** port) | `main.js` ~1320, ~2023 |
| → the injected UI can't load from another port. Ship it inline through CDP and talk over a CDP binding, with no network | |
| No Electron fuses configured in `app/package.json` → Chromium `--remote-debugging-port` works | |
| Quick-update relaunch runs `spawn(exe, [])` and **drops our launch args** | `app/patch-apply.cjs` ~134 |
| Profile: `%APPDATA%\AimTrainer`. The `AIM_PROFILE` env var overrides it (use in tests) | `main.js` ~29 |
| Player data is in localStorage + IndexedDB. Playlists are in localStorage | `docs/architecture.md`, `app/playlist.js` |
| Drill JSON format is documented | `docs/scenario-format.md` |
| 3D maps are **not MIT**. Load them from the user's install at runtime and never redistribute | README |

VALORANT replays: `.vrf` files in `%LOCALAPPDATA%\VALORANT\Saved\Demos`. They only play on the patch they were recorded on and are deleted at Act end. **Coach converts them right away, so the data is kept permanently.**

vrfkit (Rust, Apache-2.0) exports Parquet. `movement.parquet` has `time_ms, character_net_guid, pos_xyz (cm), yaw/pitch (deg, [0,360), pitch>180 = looking down), vel_xyz, timestamp (128 Hz server tick, resets each round)`. `tools/extract_damage_events.py` gives damager/victim, weapon, origin/impact, bone and killed. `extract_match_observations.py` gives ammo decreases (≈ shots). Each VALORANT build needs its own transform in vrfkit, so a new patch means waiting for a vrfkit update.

---

## 3. Packages (pnpm monorepo, TypeScript, Node 24)

| Package | Job | Rule |
|---|---|---|
| `packages/contracts` | zod schemas + types: Drill, Playlist, RoundResult, Engagement, Clip, WeaknessReport, MCP I/O, bridge messages | Single source of truth. Every boundary parses with these |
| `packages/adapter-openvaim` | In-page script (esbuild IIFE, zero deps): Coach button, panel, read round history, write playlists/drills, trigger openVaim's updater | **The only code that knows openVaim internals.** One `hooks/*.ts` file per integration point, each with `probe()` |
| `apps/coach` | Electron tray app: launcher, CDP bridge, local API, viewer window, self-update | Never imports openVaim code |
| `packages/replay` | vrfkit runner → Parquet → DuckDB → engagements → metrics → baseline → ranking | Pure functions, deterministic, golden-tested. No LLM |
| `packages/drills` | Weakness → drill/playlist/warmup templates + validator mirroring `scenario-format.md` | Output must pass the validator before writing |
| `packages/viewer` | Canvas2D minimap viewer (v1), three.js (v2) | Gets data only through the Clip/Track contracts |
| `packages/mcp` | stdio MCP server, thin client of the Local API | No logic. Read-only DB + inbox folder when Coach is down |
| `tools/canary` | Nightly test against the latest openVaim release + latest vrfkit | Blocks our release channel on failure |

---

## 4. Injection & bridge

1. Launcher finds openVaim (registry/install dir, else asks once) and spawns it with `--remote-debugging-port=<random free>`. Bind is 127.0.0.1 only.
2. Poll `/json/version` → connect over CDP (`chrome-remote-interface`). Then `Page.addScriptToEvaluateOnNewDocument(adapter bundle)` and `Runtime.addBinding("__coach")`, and also evaluate once on the current page.
3. On load, the adapter runs every `probe()` and reports a **feature matrix** (e.g. `{lobbyButton:ok, roundHistory:ok, playlistsWrite:ok, updaterTrigger:missing}`). Coach enables only features whose probe passed. Panel shows a health dot.
4. **Relaunch after an openVaim update:** the launcher sees the updater or installer process, then a new openVaim process without our port. It closes that window gracefully (WM_CLOSE, so storage flushes) and relaunches with the hook. You see one quick restart.
5. **Kill switch:** hold Shift while launching Coach → vanilla openVaim, no injection.
6. **Keep the game fast:** the in-page panel is small (no three.js, no heavy work). Heavy work runs in Coach processes, and nothing runs while the mouse is locked in a round (reuse openVaim's page-watch pattern: sleep while pointer-locked).

Security: the debug port lets local programs drive openVaim. Use a random port bound to localhost, keep it open only while Coach runs, and send no tokens through the page.

---

## 5. Data

- `%APPDATA%\VaimCoach\coach.duckdb`: tables `replays, players, engagements, metrics, clips, baselines, trainer_rounds, drills_created, playlists_created, reviews`.
- `%APPDATA%\VaimCoach\replays\<matchId>\*.parquet`: vrfkit output, kept forever.
- `%APPDATA%\VaimCoach\inbox\*.json`: queued MCP writes while Coach is down.
- `%APPDATA%\VaimCoach\logs\`: rotating logs per process.
- Everything stays local. Nothing is uploaded: no replays and no derived data.

---

## 6. Replay pipeline

```
.vrf (watched Demos folder or drag-drop)
 → vrfkit export (child proc, 120 s timeout, mem cap) → if build unsupported: status "waiting for parser"
 → ingest Parquet into DuckDB
 → identity: character_net_guid → player subject → "me" (configured Riot ID)
 → calibrate offsets (below)
 → detect engagements → compute metrics → update baseline → score → pick top 3
 → WeaknessReport (contract) → panel badge + viewer markers + MCP
```

**Calibration (data-driven, no magic numbers):**
- Eye offset = median(`damage.origin − my_pos`) over my shots.
- Head offset, standing and crouched = median(`impact − victim_pos`) over `bone=head` hits, all players.

**Engagement (v1, no line-of-sight):**
- Seeded by events: my shots (attributed to the in-cone enemy closest to the crosshair) and damage between us, chained until 1.5 s of quiet or a kill. Every kill I make or take yields one; a chain with no action of mine counts only if they were in my view cone.
- `first_sight_t` = reaction onset: walk back from the first event while my view was turning (≥ 30°/s, flicks and overshoots) or the enemy was within 5° of the crosshair (held angle), at most 3 s. After a turn the placement error is taken at the onset; for a held angle it is the median over the held stretch (the onset itself sits on the 5° line by construction). Cone entry is not used: enemies enter the wide cone through walls, so it only measured the cone edge.
- End: either player dies, or 1.5 s with no shots or damage.
- **Visibility (v1.5):** an enemy behind a wall is not "seen": no shot attribution, the onset walk-back stops there, and a passive death through a wall is no duel. Two sources, best first: the game's death reveal (`SoundTheAlarm.SpottedCharactersOnDeath` in fields.parquet: who I had in sight when I died, positive evidence only) and a 2D wall check (grid of every 50 cm cell any player stood on this match; a line crossing ≥ 1.5 m nobody walked is a wall; off below ~500 m² walked). No height, no smokes. `engagement.wallCheck` turns the grid off.
- **v2:** replace the cone with a line-of-sight raycast against the map mesh (needs per-map alignment of openVaim geometry to VALORANT coords: fit a transform so player feet land on floor geometry).

**Signs (verify with a test fixture of a known kill):** UE is left-handed and Z-up, so yaw grows when turning right.
`yaw_err = wrap(target_yaw − view_yaw)` → **> 0 means the crosshair was LEFT of the target**.
`pitch_err > 0` means the crosshair was **LOW**.

---

## 7. Top-3 math (cheap for Claude)

Metrics per engagement:

| metric | meaning |
|---|---|
| `xhair_yaw_err`, `xhair_pitch_err` | signed deg at first sight (crosshair placement) |
| `flick_err` | angle at first shot |
| `overshoot` | yaw_err changed sign between sight and first shot beyond a threshold |
| `t_first_shot`, `t_first_dmg` | ms from first sight; `t_first_dmg` ≥ `ttdMaxMs` (1 s) is not a duel reaction and is left unmeasured (Leetify) |
| `moving_shot_share` | share of my shots above `movingSpeedShare` (25%) of gun run speed, VALORANT's accuracy dead zone (Leetify uses the same idea at 34% in CS2) |
| `off_head_share` | share of aim samples from first sight to first shot with \|pitch_err\| > `headLevelDeg` |
| `settle_ms` | ms from first sight until the crosshair is within `settleDeg` of the head and no longer turning, up to the engagement end (OP.GG's "aim settle time") |
| `first_bullet` | head/body/leg/miss |
| `outcome` | won / lost / traded (teammate killed them ≤3 s after) / disengaged |

**Baseline:** rolling median + MAD per metric over your last 200 engagements. Below 30 it's marked "provisional" and uses config thresholds.

**Score:**
```
z_m        = (|x_m| − median|x_m|) / (1.4826 · MAD_m)
clip_score = outcome_w · Σ_m  w_m · max(0, z_m)      outcome_w: lost 1.0, traded 0.7, won 0.3
dominant   = argmax_m term
```
**Pick:** sort by score and take the top 3 with **different `dominant` metrics**, so you get 3 different lessons (fill by score if fewer exist). Ties go to the earlier round.

**Report to Claude (≤ ~600 tokens):** match meta, per-metric median vs baseline + n, directional bias (mean signed yaw/pitch → "you sit left / low"), and 3 clips:
`{id, round, t_round, t_replay_ms, enemy_agent, weapon, dominant, value, z, outcome, line}`.
`line` comes from a template, not the LLM: `R7 1:23 · crosshair 12° left of Jett's peek · lost`.
Claude never reads Parquet or tick data.

---

## 8. Review indicators

**Inside openVaim (injected panel):**
- Coach button in the top bar with a **badge = unreviewed clips**.
- Coach screen, one reading order: the match and its result; the worst weakness as a plain sentence next to what is usual for you (`clips[].usual`, the baseline; null while provisional), its meaning, **Watch the moment** and **Train it**, drawn to scale; the other weaknesses in the same shape; progress over time and the warmup. Every other state fills the same places.
- On a native page (`html[data-vc-native]`) the button, badge and screen show only while `html[data-vc-coach="on"]` (live through the window event `vc-coach-change`; missing = off). Replays and drills do not depend on it.

**Match player (Coach, 3D):** Watch opens the whole match from my own eyes in openVaim's map, with my hands, gun, crosshair and aspect ratio. A borderless Coach window covers the game's page exactly, because openVaim only loads its own address and three.js stays out of its page (rule 6); a round closes it. One timeline: rounds at true length, mistakes in red, Train this and Got it.

**Minimap viewer (fallback without openVaim or the map):**
- v1 2D minimap. Minimaps and transforms come from valorant-api.com map data (`xMultiplier, yMultiplier, xScalarToAdd, yScalarToAdd`; check the axis order against a known spawn). Coach fetches and caches them. The page never touches the network.
- Players as dots + your view cone. **Two rays: where you aimed vs where the enemy's head was.**
- Round timeline with every engagement as a tick and the **top 3 in red**. `J/K` = prev/next clip, loop from first_sight−2 s to end+1 s, 0.25× / 0.5× / 1×.
- **Mark reviewed + note** → clears the badge and is stored for Claude.
- Shows the VALORANT replay timestamp (round + time) in case you want to check the real replay.
- v2: 3D POV using openVaim map geometry loaded from your install at runtime.

---

## 9. Drills, playlists, warmups

- Templates map dominant weakness → drill. v1 picks existing openVaim drills and our generated ones:
  crosshair placement → pre-aim on the same map · overshoot → micro-flick · moving shots → counter-strafe / Aim Rush · slow first shot → holds with swing triggers.
- **"In-game gap" warmup:** calibration flicks → pre-aim on today's maps → **long quiet holds with random-timed swings** → anti-flash. Ordered by your current top weaknesses.
- Generated drills are named `AI · …` so Coach never touches your own. Every write is validated, logged and undoable (Coach keeps a snapshot; openVaim also backs up at launch).
- Playlist fields (round length, run count, min score…) depend on the openVaim version, so the adapter probes which ones exist.
- v2: "Train this clip" builds a drill from the replay (bot spawn + peek timing from the real duel), once map alignment exists.

---

## 10. MCP server

Tools: `get_profile_summary`, `analyze_replay(path|"latest")`, `list_clips(status)`, `get_clip(id)`, `mark_clip_reviewed(id, note)`, `list_drills`, `create_drill(template, params)`, `create_playlist(name, steps)`, `create_warmup(focus?)`, `start_playlist(id)`, `train_fight(clipId | matchId+engagementId)`, `train_deaths(matchId)`, `get_training_results(since)`.

`train_fight` / `train_deaths` are the match player's "Train this" / "All my deaths": the fight(s) rebuilt as `AI · ` drills, put in a playlist and started; they answer the playlist id and drill codes. Queued like other writes while openVaim is detached, and dropped if not applied within 10 minutes (like `start_playlist`).

- Talks to the Local API (`%APPDATA%\VaimCoach\api.json` = port + token).
- If Coach is down: reads go to DuckDB read-only, and writes go to `inbox/` and are applied at the next launch.
- Every response is compact JSON shaped by `contracts`. No raw tick data.
- Installed: Coach ships the server as `resources/app.asar.unpacked/dist/mcp.mjs`, run by `vaim-coach.exe` with `ELECTRON_RUN_AS_NODE=1` (no Node install). Tray "Connect to Claude" (or the match player's POST `claude`) writes that into Claude Desktop's config and `claude mcp add --scope user` (`apps/coach/src/app/claude-connect.ts`). The same one-click connect sits in openVaim's own Settings › General, at the bottom ("AI coach", `adapter-openvaim/hooks/settings-section.ts`, bridge `settingsOpened`/`connectAi` → `connectState`, not a tab): Connect Claude (as above), Connect ChatGPT (the ChatGPT desktop app and Codex CLI share `$CODEX_HOME/config.toml`, default `~/.codex`; Coach edits only its `[mcp_servers.vaim-coach]` table, `codex-config.ts`), and for ChatGPT in the browser a copyable OpenAI Secure MCP Tunnel setup (`tunnel-client init --sample sample_mcp_stdio_local … --mcp-command`, paths only; the user brings the tunnel and its key). Server `instructions` + prompt `fix_my_aim` carry the "build me a drill for my aim" workflow.

---

## 11. Updates ("Update all" = one click)

| Part | Mechanism |
|---|---|
| openVaim | Its own updater, untouched. The panel button triggers it via the adapter if the probe passes, else points at openVaim's button |
| Coach | `electron-updater` from your GitHub releases. Only ships if the canary is green |
| vrfkit | Separate "parser pack" (exe + SHA-256), so new VALORANT patch support doesn't need a Coach release |
| Relaunch | Launcher re-attaches automatically after an openVaim update (§4.4) |

**Canary (GitHub Actions, windows-latest, nightly + on new upstream release):** download the latest openVaim portable build → run with `AIM_PROFILE=<temp>` → Coach attaches → all probes must pass → screenshot → stop. Same for the latest vrfkit against the golden replays. On failure: open an issue and **hold the Coach update channel**. You keep a working version.

---

## 12. Risks

| Risk | Effect | Fallback |
|---|---|---|
| Upstream blocks `--remote-debugging-port` | No injection | Coach runs standalone (viewer, MCP, replay all still work) + Plan B fork |
| openVaim UI/storage changes | That probe fails → only that feature off | Fix one `hooks/*.ts` file, canary confirms |
| New VALORANT patch | Replays queue as "waiting for parser" | Parser pack update |
| Act ends | Replays deleted by Riot | Auto-convert on download (watch folder) |
| Riot terms | Reverse-engineered format = grey area | Local only, never upload, never touch the game process |
