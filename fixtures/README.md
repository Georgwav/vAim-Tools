# fixtures

Test data for every track. **Golden replays are private** (CLAUDE.md rule 10): `.vrf`
files and anything derived from them stay out of git (see `.gitignore`).

```
fixtures/
  replays/      <matchId>.vrf            your own VALORANT replays (git-ignored)
  expected/     <matchId>.private.json   expected WeaknessReport + notes (git-ignored)
                <name>.json              hand-written, non-private expectations (committed)
  snapshots/    openvaim/<version>/      saved DOM + storage snapshots for adapter probe tests (T2)
                parquet/<name>/          tiny synthetic Parquet/JSON tables for replay unit tests (T3)
```

## Adding your own `.vrf`

1. Play a match, then in VALORANT open Career → the match → download the replay.
   It lands in `%LOCALAPPDATA%\VALORANT\Saved\Demos`. Riot deletes these at Act end, so copy them now.
2. Copy the file to `fixtures/replays/<matchId>.vrf`. Keep the name as the match id.
3. Write `fixtures/expected/<matchId>.private.json`:
   ```json
   {
     "riotId": "Name#TAG",
     "gameBuild": "release-xx.yy",
     "knownKill": { "round": 3, "tRoundMs": 41250, "victimAgent": "Jett", "crosshair": "left" },
     "notes": "Round 3 kill used for the sign test (ARCHITECTURE §6)."
   }
   ```
   `knownKill` is a duel you remember well, used to check the yaw/pitch signs.
4. Run `pnpm --filter @vaim-coach/replay test:golden`. The first run writes
   `expected/<matchId>.report.private.json`; review it and keep it as the golden file.

T3 is done when golden tests pass on at least 3 of your replays.
Replays only parse on a VALORANT build that vrfkit supports. A replay from an
unsupported build should produce status `waiting_for_parser`, which is itself a useful fixture.
