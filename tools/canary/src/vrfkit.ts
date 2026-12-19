import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";

export async function sha256File(path: string): Promise<string> {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk as Buffer);
  return h.digest("hex");
}

export interface VrfkitCheck {
  ok: boolean;
  sha256: string;
  detail: string;
}

/** Hash the binary and make sure it starts and answers --version within the timeout (child process, rule 5). */
export async function checkVrfkit(exe: string, timeoutMs = 30_000): Promise<VrfkitCheck> {
  const sha256 = await sha256File(exe);
  const run = await new Promise<{ code: number | null; out: string; timedOut: boolean; error?: string }>((resolve) => {
    let out = "";
    let timedOut = false;
    const child = spawn(exe, ["--version"], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.stdout.on("data", (d: Buffer) => { out += d.toString(); });
    child.stderr.on("data", (d: Buffer) => { out += d.toString(); });
    child.on("error", (e) => { clearTimeout(timer); resolve({ code: null, out, timedOut, error: e.message }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, out, timedOut }); });
  });
  const text = run.out.trim().split(/\r?\n/)[0]?.slice(0, 200) ?? "";
  if (run.error) return { ok: false, sha256, detail: `failed to start: ${run.error}` };
  if (run.timedOut) return { ok: false, sha256, detail: `--version timed out after ${timeoutMs} ms` };
  if (run.code !== 0) return { ok: false, sha256, detail: `--version exited ${run.code}: ${text}` };
  return { ok: true, sha256, detail: text || "started ok" };
}
