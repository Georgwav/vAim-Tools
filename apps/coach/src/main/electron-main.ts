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
import type { ImportPick, PanelState } from "@vaim-coach/contracts";
import type { ViewerPayload } from "@vaim-coach/viewer";
import { fileLogger } from "../api/log.js";
import { resolvePaths } from "../db/paths.js";
import { createCoachLauncher, createTray, findOpenVaim, loadAdapterBundle, type CoachSession, type ElectronLike } from "../launcher/index.js";
import { viewerHtml } from "../viewer/html.js";
import { povWindow } from "./pov-window.js";
import type { PageChannel } from "../app/services.js";
import { loadConfig, sessionChannel, startCoach, type Coach } from "../app/index.js";

const { autoUpdater } = electronUpdater;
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
  await app.whenReady();
  app.on("window-all-closed", () => {
    /* tray app: stay alive without windows */
  });
  setupUpdater();

  const config = await loadConfig(paths, log);
  const launcher = await createCoachLauncher({
    ...(config.openVaimPath ? { configuredExePath: config.openVaimPath } : {}),
    loadBundle: () => loadAdapterBundle(asset("adapter.js")),
    log: launcherLog,
    takeoverOnStart: true,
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
  const { update } = createTray({ Tray, Menu, nativeImage } as unknown as ElectronLike, {
    restart: () => void session?.start(),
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
    await session.start();
    // Coach stays in the tray when openVaim closes: starting it again opens openVaim again.
    app.on("second-instance", () => {
      const k = session.status.launcher.kind;
      if (k === "stopped" || k === "failed" || k === "idle") void session.start().catch((e: unknown) => log.error("restart failed", { error: String(e) }));
    });
  } else {
    update({ launcher: { kind: "idle" }, injected: false, features: {} }, exeFound);
  }
  log.info("coach main ready", { exeFound, vanilla: launcher.vanilla });
}

void main().catch((e: unknown) => {
  log.error("coach failed to start", { error: e instanceof Error ? (e.stack ?? e.message) : String(e) });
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
