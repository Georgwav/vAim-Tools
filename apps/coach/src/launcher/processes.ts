import { execFile } from "node:child_process";
import type { OpenVaimProcess, ProcessOps } from "./types.js";

const PORT_RE = /--remote-debugging-port=(\d+)/;

interface CimRow {
  ProcessId: number;
  Name?: string | null;
  CommandLine?: string | null;
}

/** Turns raw process rows into openVaim main processes. Electron helpers carry `--type=` and are skipped. */
export function toOpenVaimProcesses(rows: CimRow[], exeName: string): OpenVaimProcess[] {
  const want = exeName.toLowerCase();
  return rows
    .filter((r) => (r.Name ?? "").toLowerCase() === want)
    .filter((r) => !/\s--type=/.test(r.CommandLine ?? ""))
    .map((r) => {
      const cmd = r.CommandLine ?? "";
      const m = PORT_RE.exec(cmd);
      const p: OpenVaimProcess = { pid: r.ProcessId, commandLine: cmd, hooked: !!m };
      if (m) p.port = Number(m[1]);
      return p;
    });
}

/** ConvertTo-Json emits an object for one row and an array for many. */
export function parseCimJson(stdout: string): CimRow[] {
  const s = stdout.trim();
  if (!s) return [];
  const v: unknown = JSON.parse(s);
  const arr = Array.isArray(v) ? v : [v];
  return arr.filter(
    (r): r is CimRow => !!r && typeof r === "object" && typeof (r as CimRow).ProcessId === "number",
  );
}

function ps(command: string, timeout = 8_000): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", command],
      { windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => resolve(err ? "" : String(stdout)),
    );
  });
}

export interface WindowsProcessOpsOptions {
  exeName: string;
  /** Regexes matched against process names to detect openVaim's updater/installer. */
  updaterNamePatterns?: RegExp[];
}

/** Windows implementation: CIM queries + `taskkill /PID` without /F (sends WM_CLOSE). */
export function windowsProcessOps(opts: WindowsProcessOpsOptions): ProcessOps {
  const updaterPatterns = opts.updaterNamePatterns ?? [/^openvaim.*(setup|install|update)/i];
  return {
    async listOpenVaim() {
      const name = opts.exeName.replace(/'/g, "''");
      const out = await ps(
        `Get-CimInstance Win32_Process -Filter "Name='${name}'" | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress`,
      );
      try {
        return toOpenVaimProcesses(parseCimJson(out), opts.exeName);
      } catch {
        return [];
      }
    },
    async updaterRunning() {
      const out = await ps(`Get-Process | Select-Object -ExpandProperty ProcessName`);
      return out.split(/\r?\n/).some((n) => updaterPatterns.some((re) => re.test(n.trim())));
    },
    requestClose(pid) {
      return new Promise((resolve) => {
        execFile("taskkill", ["/PID", String(pid)], { windowsHide: true, timeout: 5_000 }, () => resolve());
      });
    },
    isAlive,
  };
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}
