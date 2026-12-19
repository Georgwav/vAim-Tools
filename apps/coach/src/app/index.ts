/**
 * Coach composition root (Phase 4). Electron-free so the whole flow is testable in Node:
 * electron-main.ts passes a CoachSession channel and a BrowserWindow viewer; tests pass fakes.
 */
import type { CoachConfig } from "@vaim-coach/contracts";
import type { ParserPack } from "@vaim-coach/replay";
import { ingestExport } from "@vaim-coach/replay";
import { startCoachData, type CoachData } from "../api/index.js";
import { fileLogger, type Logger } from "../api/log.js";
import type { CoachServices } from "../api/services.js";
import { resolvePaths, type CoachPaths } from "../db/paths.js";
import type { CoachSession } from "../launcher/session.js";
import { MinimapStore } from "../viewer/minimaps.js";
import { ViewerService, type ViewerWindow } from "../viewer/service.js";
import { createAnalyzer, type MatchLoader } from "./analyzer.js";
import { CoachController, type UpdateStatus } from "./controller.js";
import { createServices, type PageChannel } from "./services.js";
import { loadConfig, loadIdentity, loadParserPack } from "./settings.js";
import { createViewerSource } from "./viewer-source.js";

export interface StartCoachOptions {
  channel: PageChannel;
  viewerWindow: ViewerWindow;
  paths?: CoachPaths;
  log?: Logger;
  version?: string;
  /** Tests: synthetic vrfkit export + ingest. */
  loader?: MatchLoader;
  workerUrl?: URL;
  /** null disables minimaps (tests, offline). Default: valorant-api.com, cached in <home>/maps. */
  minimaps?: MinimapStore | null;
  updates?: UpdateStatus;
  demosSettleMs?: number;
  analyzeWaitMs?: number;
}

export interface Coach {
  data: CoachData;
  services: CoachServices;
  controller: CoachController;
  viewer: ViewerService;
  paths: CoachPaths;
  stop(): Promise<void>;
}

export async function startCoach(o: StartCoachOptions): Promise<Coach> {
  const paths = o.paths ?? resolvePaths();
  const log = o.log ?? fileLogger(paths.logs, "coach");

  // Re-read on every analysis so a PUUID or parser pack added while Coach runs is picked up.
  let config: CoachConfig = await loadConfig(paths, log);
  let meSubject: string | null = (await loadIdentity(paths, log)).meSubject;
  let pack: ParserPack | null = await loadParserPack(paths, log);
  const reload = async () => {
    config = await loadConfig(paths, log);
    meSubject = (await loadIdentity(paths, log)).meSubject;
    pack = await loadParserPack(paths, log);
  };

  const loader = o.loader;
  const ingest = loader ? (dir: string) => loader.ingest(dir) : (dir: string) => ingestExport({ exportDir: dir });
  const analyzer = createAnalyzer({
    paths,
    log,
    config: () => config,
    meSubject: () => meSubject,
    parserPack: () => pack,
    ...(o.loader ? { loader: o.loader } : {}),
    ...(o.workerUrl ? { workerUrl: o.workerUrl } : {}),
  });

  let data: CoachData | null = null;
  let controller: CoachController | null = null;
  const services = createServices({
    channel: o.channel,
    config: () => config,
    db: () => data?.db ?? null,
    analyze: async (file, db) => {
      await reload();
      try {
        await analyzer(file, db);
      } finally {
        await controller?.refreshPanel();
      }
    },
  });

  data = await startCoachData({
    services,
    paths,
    log,
    ...(o.version ? { version: o.version } : {}),
    ...(o.demosSettleMs === undefined ? {} : { demosSettleMs: o.demosSettleMs }),
    ...(o.analyzeWaitMs === undefined ? {} : { analyzeWaitMs: o.analyzeWaitMs }),
  });
  const db = data.db;

  const viewerLog = (level: "info" | "warn" | "error", msg: string, d?: Record<string, unknown>) => log[level](msg, d);
  const minimaps = o.minimaps === undefined ? new MinimapStore({ dir: `${paths.home}/maps`, log: viewerLog }) : o.minimaps;
  const viewer = new ViewerService({
    db,
    source: createViewerSource({ paths, db, ingest, meSubject: () => meSubject }),
    window: o.viewerWindow,
    minimaps,
    config: () => config,
    onReviewed: () => void controller?.refreshPanel(),
    log: viewerLog,
  });

  controller = new CoachController({
    channel: o.channel,
    data,
    services,
    viewer,
    log,
    updates: o.updates ?? {
      coach: () => "current",
      parser: () => (pack ? "current" : "waiting"),
      checkCoach: async () => {},
    },
  });
  controller.start();
  const ctl = controller;
  const d = data;
  log.info("coach started", { version: o.version ?? null, home: paths.home, parserPack: !!pack, meSubject: !!meSubject });

  return {
    data: d,
    services,
    controller: ctl,
    viewer,
    paths,
    async stop() {
      ctl.stop();
      await d.stop();
    },
  };
}

/** PageChannel over the launcher's CoachSession (T1). */
export function sessionChannel(session: CoachSession): PageChannel {
  return {
    attached: () => session.status.injected,
    features: () => session.status.features,
    request: (body, opts) => session.request(body, opts),
    post: (body) => session.post(body),
    onMessage(cb) {
      const h = (m: Parameters<typeof cb>[0]) => cb(m);
      session.on("message", h);
      return () => void session.off("message", h);
    },
  };
}

export { CoachController, TRAIN_PLAYLIST, type UpdateStatus } from "./controller.js";
export { createServices, type PageChannel } from "./services.js";
export { createAnalyzer, exportDirFor, type MatchLoader } from "./analyzer.js";
export { loadConfig, loadIdentity, saveIdentity, loadParserPack, identityPath, parserPackPath } from "./settings.js";
