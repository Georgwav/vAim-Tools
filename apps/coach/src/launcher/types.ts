/** Minimal structured logger. Coach's main process passes its JSON-lines logger in. */
export interface Logger {
  debug(msg: string, data?: Record<string, unknown>): void;
  info(msg: string, data?: Record<string, unknown>): void;
  warn(msg: string, data?: Record<string, unknown>): void;
  error(msg: string, data?: Record<string, unknown>): void;
}

export const nullLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
};

/** One openVaim main process as seen by the OS (Electron helpers are filtered out). */
export interface OpenVaimProcess {
  pid: number;
  /** Full command line, if the OS exposed it. */
  commandLine: string;
  /** True when started with our --remote-debugging-port flag. */
  hooked: boolean;
  /** The port from --remote-debugging-port, when hooked. */
  port?: number;
}

/** OS process access, injected so tests can fake it. */
export interface ProcessOps {
  /** Main openVaim processes currently running. */
  listOpenVaim(): Promise<OpenVaimProcess[]>;
  /** True while an openVaim updater/installer process is running. */
  updaterRunning(): Promise<boolean>;
  /** Ask a process to close its window (WM_CLOSE on Windows), so storage flushes. Never force-kills. */
  requestClose(pid: number): Promise<void>;
  isAlive(pid: number): boolean;
}
