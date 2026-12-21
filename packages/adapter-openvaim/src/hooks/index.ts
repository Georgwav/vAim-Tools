import type { Hook } from "./types.js";
import { pointerLockSleep } from "./page-watch.js";
import { lobbyButton, badge } from "./lobby-button.js";
import { panel } from "./panel.js";
import { roundHistory } from "./round-history.js";
import { playlistsRead, playlistsWrite, playlistStart } from "./playlists.js";
import { drillsRead, drillsWrite } from "./drills.js";
import { gameLook } from "./game-look.js";
import { updaterTrigger } from "./updater.js";
import { skin } from "./skin.js";

/** Every integration point, one per Feature. */
export const HOOKS: readonly Hook[] = [
  pointerLockSleep, lobbyButton, badge, panel, roundHistory,
  playlistsRead, playlistsWrite, playlistStart, drillsRead, drillsWrite, updaterTrigger, gameLook, skin,
];

export { safeProbe, type Hook } from "./types.js";
