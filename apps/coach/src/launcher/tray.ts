import type { SessionStatus } from "./session.js";
import { trayIconDataUrl as icon } from "./trayIcon.js";

export interface TrayItem {
  id: "status" | "health" | "restart" | "locate" | "claude" | "quit";
  label: string;
  enabled: boolean;
}

export interface TrayModel {
  tooltip: string;
  /** Health dot colour for the icon. */
  health: "green" | "yellow" | "red" | "grey";
  items: TrayItem[];
}

/** Pure: turns session status into what the tray shows. Electron wiring is in createTray(). */
export function trayModel(s: SessionStatus, opts: { exeFound: boolean }): TrayModel {
  const l = s.launcher;
  const feats = Object.entries(s.features);
  const failing = feats.filter(([, v]) => !v.ok).map(([k]) => k);
  let status: string;
  let health: TrayModel["health"] = "grey";
  switch (l.kind) {
    case "attached":
      status = s.injected ? "Coach is on in openVaim" : "Connecting to openVaim…";
      health = !s.injected ? "yellow" : failing.length ? "yellow" : "green";
      break;
    case "launching":
      status = "Starting openVaim…";
      health = "yellow";
      break;
    case "waiting-relaunch":
      status = "openVaim is restarting…";
      health = "yellow";
      break;
    case "vanilla":
      status = "openVaim without Coach (Shift held)";
      break;
    case "unhooked-running":
      status = "openVaim is running without Coach";
      health = "red";
      break;
    case "failed":
      status = `Coach could not attach: ${l.reason}`;
      health = "red";
      break;
    case "stopped":
      status = "openVaim is closed";
      break;
    default:
      status = opts.exeFound ? "Idle" : "openVaim not found";
      if (!opts.exeFound) health = "red";
  }
  const running = l.kind === "attached" || l.kind === "launching" || l.kind === "waiting-relaunch";
  const items: TrayItem[] = [{ id: "status", label: status, enabled: false }];
  if (feats.length) {
    items.push({
      id: "health",
      label: failing.length ? `Off: ${failing.join(", ")}` : `All ${feats.length} features OK`,
      enabled: false,
    });
  }
  items.push(
    {
      id: "restart",
      label: l.kind === "unhooked-running" || l.kind === "vanilla" ? "Restart openVaim with Coach" : "Open openVaim",
      enabled: opts.exeFound && !running,
    },
    { id: "locate", label: "Locate openVaim…", enabled: true },
    { id: "claude", label: "Connect to Claude", enabled: true },
    { id: "quit", label: "Quit Coach", enabled: true },
  );
  return { tooltip: `vaim-coach · ${status}`, health, items };
}

/** The bits of Electron the tray uses, typed structurally so this module needs no electron dependency. */
export interface ElectronLike {
  Tray: new (image: unknown) => {
    setToolTip(t: string): void;
    setImage(image: unknown): void;
    setContextMenu(menu: unknown): void;
    destroy(): void;
  };
  Menu: { buildFromTemplate(template: MenuEntry[]): unknown };
  nativeImage: { createFromDataURL(url: string): unknown };
}

export type MenuEntry =
  | { type: "separator" }
  | { label: string; enabled: boolean; click?: () => void };

export interface TrayActions {
  restart(): void;
  locate(): void;
  /** Registers Coach's MCP server with Claude Desktop / Claude Code and shows the result. */
  claude(): void;
  quit(): void;
}

/** Menu template for a model. Pure, so it is testable without Electron. */
export function trayMenuTemplate(m: TrayModel, actions: TrayActions): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const it of m.items) {
    if (it.id === "restart" || it.id === "claude" || it.id === "quit") out.push({ type: "separator" });
    const click = it.id === "restart" || it.id === "locate" || it.id === "claude" || it.id === "quit" ? actions[it.id] : undefined;
    out.push(click ? { label: it.label, enabled: it.enabled, click } : { label: it.label, enabled: it.enabled });
  }
  return out;
}

/** Creates the tray icon. Call update() on every session status change. */
export function createTray(electron: ElectronLike, actions: TrayActions) {
  const { Tray, Menu, nativeImage } = electron;
  const tray = new Tray(nativeImage.createFromDataURL(icon("grey")));
  const update = (s: SessionStatus, exeFound: boolean) => {
    const m = trayModel(s, { exeFound });
    tray.setToolTip(m.tooltip);
    tray.setImage(nativeImage.createFromDataURL(icon(m.health)));
    tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate(m, actions)));
  };
  return { tray, update };
}
