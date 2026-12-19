import fs from "node:fs";
import path from "node:path";
import { isAlive } from "../../processes.js";
import type { OpenVaimProcess, ProcessOps } from "../../types.js";

/** ProcessOps over the fake-openvaim registry dir (stands in for the Windows CIM queries). */
export function fakeRegistryOps(reg: string): ProcessOps {
  return {
    async listOpenVaim() {
      const out: OpenVaimProcess[] = [];
      for (const f of fs.readdirSync(reg)) {
        if (!f.endsWith(".json")) continue;
        try {
          const e = JSON.parse(fs.readFileSync(path.join(reg, f), "utf8")) as { pid: number; args: string[] };
          if (!isAlive(e.pid)) continue;
          const cmd = e.args.join(" ");
          const m = /--remote-debugging-port=(\d+)/.exec(cmd);
          const p: OpenVaimProcess = { pid: e.pid, commandLine: cmd, hooked: !!m };
          if (m) p.port = Number(m[1]);
          out.push(p);
        } catch {
          // partially written; next poll
        }
      }
      return out;
    },
    async updaterRunning() {
      return false;
    },
    async requestClose(pid) {
      fs.writeFileSync(path.join(reg, `${pid}.close`), "1");
    },
    isAlive,
  };
}
