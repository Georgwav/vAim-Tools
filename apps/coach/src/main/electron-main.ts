/**
 * Coach's Electron main process (ARCHITECTURE §1): tray app that launches openVaim with the
 * adapter injected (T1/T2), runs the data side (T5), analysis (T3), drills (T4), the viewer
 * window (T6) and its own updater (electron-updater, T8). Bundled by build.mjs → dist/main.cjs.
 * Any failure here is logged; openVaim itself keeps running untouched (rules 1, 5).
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Notification, Tray } from "electron";
import electronUpdater from "electron-updater";
import { ATTACH_FLAG, type ImportPick, type PanelState } from "@vaim-coach/contracts";
import type { ViewerPayload } from "@vaim-coach/viewer";
import { fileLogger } from "../api/log.js";
import { resolvePaths } from "../db/paths.js";
import { createCoachLauncher, createTray, defaultKillSwitchDeps, findOpenVaim, loadAdapterBundle, readGameInfo, writeLaunchInfo, type CoachSession, type ElectronLike } from "../launcher/index.js";
import { viewerHtml } from "../viewer/html.js";
import { povWindow } from "./pov-window.js";
import type { PageChannel } from "../app/services.js";
import { loadConfig, sessionChannel, startCoach, type Coach } from "../app/index.js";

const { autoUpdater } = electronUpdater;
/** How long a Coach the game started stays after the game closed. */
const UNUSED_MS = 60_000;
const paths = resolvePaths();
const log = fileLogger(paths.logs, "coach");
const launcherLog = { debug: () => {}, info: log.info, warn: log.warn, error: log.error };
const here = __dirname; // dist/ (CommonJS bundle)
const asset = (name: string) => join(here, name);
/** Files listed in asarUnpack (package.json "build") sit in app.asar.unpacked next to app.asar. */
const unpacked = (name: string) => {
  const p = asset(name).replace(/app\.asar(?=[\\/])/, "app.asar.unpacked");
  return existsSync(p) ? p : asset(name);
};

process.on("uncaughtException", (e) => log.error("uncaught", { error: e.stack ?? e.message }));
process.on("unhandledRejection", (e) => log.error("unhandled rejection", { error: String(e) }));

/** PageChannel while openVaim was not found or the kill switch is on: every write queues or degrades. */
const offlineChannel: PageChannel = {
  attached: () => false,
  features: () => ({}),
  request: () => Promise.reject(new Error("openVaim is not attached")),
  post: async () => 0,
  onMessage: () => () => {},
};

let coachStatus: PanelState["update"]["coach"] = "current";
function setupUpdater(): void {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.on("update-available", () => (coachStatus = "available"));
  autoUpdater.on("download-progress", () => (coachStatus = "downloading"));
  autoUpdater.on("update-downloaded", () => (coachStatus = "available"));
  autoUpdater.on("update-not-available", () => (coachStatus = "current"));
  autoUpdater.on("error", (e) => log.warn("coach updater", { error: String(e) }));
  void autoUpdater.checkForUpdates().catch((e: unknown) => log.warn("coach update check failed", { error: String(e) }));
}

/** The viewer window: inline bundle, strict CSP, no node; the preload exposes window.coachViewer. */
function viewerWindow(getCoach: () => Coach | null) {
  let win: BrowserWindow | null = null;
  let payload: ViewerPayload | null = null;
  ipcMain.handle("viewer:load", () => payload);
  ipcMain.handle("viewer:markReviewed", (_e, req: unknown) => {
    const c = getCoach();
    if (!c) throw new Error("Coach is not ready");
    return c.viewer.markReviewed(req);
  });
  return {
    async show(p: ViewerPayload) {
      payload = p;
      const file = join(paths.home, "viewer.html");
      await writeFile(file, viewerHtml(await readFile(asset("viewer.js"), "utf8")));
      if (!win || win.isDestroyed()) {
        win = new BrowserWindow({
          width: 1280,
          height: 860,
          title: "Coach · Clip viewer",
          autoHideMenuBar: true,
          backgroundColor: "#0f1923", // no white flash before the page paints
          webPreferences: { preload: asset("preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
        });
        win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        win.webContents.on("will-navigate", (e) => e.preventDefault());
      }
      await win.loadFile(file);
      win.show();
      win.focus();
    },
    showPov: povWindow(),
  };
}

/** Tray "Connect to Claude": write Claude's config, then say what happened and what to ask. */
async function connectClaude(getCoach: () => Coach | null): Promise<void> {
  const c = getCoach();
  const r = c ? await c.connectClaude() : { ok: false, message: "Coach is still starting. Try again in a moment.", clients: [] };
  const opts = {
    type: r.ok ? ("info" as const) : ("warning" as const),
    title: "Connect to Claude",
    message: r.ok ? "Claude is connected to Coach" : "Claude is not connected yet",
    detail: r.message,
    buttons: ["OK"],
  };
  await dialog.showMessageBox(opts).catch((e: unknown) => {
    log.warn("claude dialog failed", { error: String(e) });
    if (Notification.isSupported()) new Notification({ title: opts.title, body: r.message }).show();
  });
}

/** openVaim runs without a debug port, so only a restart links it. It may be in use (or in a round): ask. */
async function confirmRestart(): Promise<boolean> {
  const r = await dialog.showMessageBox({
    type: "question",
    title: "vAim Coach",
    message: "Restart openVaim now?",
    detail: "openVaim is already open. Coach shows up in it after one restart.",
    buttons: ["Restart openVaim", "Not now"],
    defaultId: 0,
    cancelId: 1,
  });
  return r.response === 0;
}

async function saveOpenVaimPath(exe: string): Promise<void> {
  const raw = existsSync(paths.config) ? (JSON.parse(await readFile(paths.config, "utf8")) as Record<string, unknown>) : {};
  await mkdir(paths.home, { recursive: true });
  await writeFile(paths.config, JSON.stringify({ ...raw, openVaimPath: exe }, null, 2));
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  // Started by the game (contracts ATTACH_FLAG): link to it, import, no windows, never touch the game itself, no
  // downloads until the user imports, and quit once the game is gone. A normal start later makes it a normal Coach.
  let background = process.argv.includes(ATTACH_FLAG);
  let onSecond: ((byGame: boolean) => void) | null = null;
  const early: boolean[] = [];
  app.on("second-instance", (_e, argv) => {
    const byGame = argv.includes(ATTACH_FLAG);
    if (onSecond) onSecond(byGame);
    else early.push(byGame);
  });
  await app.whenReady();
  app.on("window-all-closed", () => {
    /* tray app: stay alive without windows */
  });
  if (app.isPackaged) await writeLaunchInfo(paths.launchJson, { exe: process.execPath, version: app.getVersion() }).catch((e: unknown) => log.warn("launch.json not written", { error: String(e) }));

  const config = await loadConfig(paths, log);
  let fromTray = false;
  const launcher = await createCoachLauncher({
    ...(config.openVaimPath ? { configuredExePath: config.openVaimPath } : {}),
    loadBundle: () => loadAdapterBundle(asset("adapter.js")),
    log: launcherLog,
    takeoverOnStart: true,
    confirmTakeover: async () => fromTray || confirmRestart(),
    findGame: () => readGameInfo(paths.gameJson),
    // Shift may well be held in the game right now: it only means "without Coach" when the user starts Coach.
    ...(background ? { killSwitchDeps: { ...defaultKillSwitchDeps, readModifierKeys: async () => null } } : {}),
  });
  const session: CoachSession | null = launcher.session;

  let coach: Coach | null = null;
  coach = await startCoach({
    channel: session ? sessionChannel(session) : offlineChannel,
    viewerWindow: viewerWindow(() => coach),
    paths,
    log,
    version: app.getVersion(),
    pov: {
      exe: async () => (await findOpenVaim({ configuredPath: config.openVaimPath ?? undefined }))?.exePath ?? null,
      pageJs: () => readFile(asset("pov.js"), "utf8"),
    },
    autoDownload: !background,
    onDownloadsAllowed: setupUpdater,
    // The analysis worker is an ES module: in the installed app it loads from disk, not from inside app.asar.
    workerUrl: pathToFileURL(unpacked("worker.mjs")),
    // Claude runs `<this exe> <app.asar.unpacked>/dist/mcp.mjs` with ELECTRON_RUN_AS_NODE=1: plain Node, no install.
    claude: { exe: process.execPath, script: unpacked("mcp.mjs") },
    pickReplays: (pick) => pickReplays(pick, config.demos.folder ?? paths.demos),
    coachUpdates: {
      status: () => coachStatus,
      check: async () => {
        if (app.isPackaged) await autoUpdater.checkForUpdates();
      },
    },
  });

  const quit = async () => {
    try {
      await session?.stop();
      await coach?.stop();
    } catch (e) {
      log.error("shutdown", { error: String(e) });
    }
    app.exit(0);
  };
  /** Background only: the game is closed (or could not be linked) and every import is done. */
  let leaving = false;
  const unused = () => background && session?.status.launcher.kind === "stopped";
  async function quitWhenUnused(): Promise<void> {
    if (leaving || !unused()) return;
    leaving = true;
    // Long enough for a game that restarts, or one that asks again.
    await new Promise((r) => setTimeout(r, UNUSED_MS));
    await coach?.controller.importQueued();
    await coach?.data.ops.idle();
    leaving = false;
    if (!unused()) return;
    log.info("game closed, background Coach quits");
    await quit();
  }
  const { update } = createTray({ Tray, Menu, nativeImage } as unknown as ElectronLike, {
    restart: () => {
      fromTray = true;
      void session?.start().finally(() => (fromTray = false));
    },
    locate: () =>
      void dialog
        .showOpenDialog({ title: "Locate openVaim.exe", properties: ["openFile"], filters: [{ name: "openVaim", extensions: ["exe"] }] })
        .then(async (r) => {
          const exe = r.filePaths[0];
          if (r.canceled || !exe) return;
          await saveOpenVaimPath(exe);
          app.relaunch();
          await quit();
        }),
    claude: () => void connectClaude(() => coach),
    quit: () => void quit(),
  });
  const exeFound = !!launcher.found;
  if (session) {
    session.on("status", (s) => update(s, exeFound));
    update(session.status, exeFound);
    const link = () => session.link().catch((e: unknown) => (log.error("attach failed", { error: String(e) }), false));
    onSecond = (byGame) => {
      if (byGame) {
        void link();
        void coach?.controller.importQueued();
        return;
      }
      if (background) {
        background = false;
        coach?.allowDownloads();
      }
      // Coach stays in the tray when openVaim closes: starting it again opens openVaim again.
      const k = session.status.launcher.kind;
      if (k === "stopped" || k === "failed" || k === "idle") void session.start().catch((e: unknown) => log.error("restart failed", { error: String(e) }));
    };
    session.on("status", () => void quitWhenUnused());
    if (background) await link();
    else await session.start();
    for (const byGame of early.splice(0)) onSecond(byGame);
  } else {
    update({ launcher: { kind: "idle" }, injected: false, features: {} }, exeFound);
  }
  log.info("coach main ready", { exeFound, vanilla: launcher.vanilla });
}

void main().catch((e: unknown) => {
  log.error("coach failed to start", { error: e instanceof Error ? (e.stack ?? e.message) : String(e) });
  if (process.argv.includes(ATTACH_FLAG)) return app.exit(1); // nobody started it by hand: no dialog over the game
  void dialog.showErrorBox("vaim-coach", `Coach could not start: ${String(e)}`);
  app.exit(1);
});

/**
 * The Replays home's Import picker: Coach's own dialog (the game's page never sees paths). Coach is brought to the
 * front first so the dialog is not hidden behind openVaim's window. null when canceled.
 */
async function pickReplays(pick: ImportPick, demos: string): Promise<string[] | null> {
  app.focus({ steal: true });
  const r = await dialog.showOpenDialog({
    title: pick === "folder" ? "Import a folder of VALORANT replays" : "Import VALORANT replays",
    buttonLabel: "Import",
    ...(existsSync(demos) ? { defaultPath: demos } : {}),
    properties: pick === "folder" ? ["openDirectory"] : ["openFile", "multiSelections"],
    ...(pick === "folder" ? {} : { filters: [{ name: "VALORANT replays", extensions: ["vrf"] }] }),
  });
  return r.canceled ? null : r.filePaths;
}
