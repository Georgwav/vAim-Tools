// "Replays" in openVaim's home: a tab next to the game's own home tabs. Only this file knows where that is.
import type { Hook } from "./types.js";
import { guard, ok, fail } from "./types.js";

export const HOME_TABS = ".hall-topnav .hall-tabs";

export const replaysHome: Hook = {
  feature: "replaysHome",
  probe: () => guard(() => (document.querySelector(HOME_TABS) ? ok("home tabs found") : fail(`home tabs (${HOME_TABS}) not on this page`))),
};
