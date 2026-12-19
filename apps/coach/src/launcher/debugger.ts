export interface DebuggerVersion {
  Browser: string;
  webSocketDebuggerUrl?: string;
  [k: string]: unknown;
}

export interface WaitForDebuggerOptions {
  port: number;
  timeoutMs?: number;
  intervalMs?: number;
  /** Return true to abort early (e.g. the spawned process already exited). */
  aborted?: () => boolean;
  fetchImpl?: typeof fetch;
}

/** Polls http://127.0.0.1:<port>/json/version until the DevTools endpoint answers. */
export async function waitForDebugger(opts: WaitForDebuggerOptions): Promise<DebuggerVersion> {
  const { port, timeoutMs = 20_000, intervalMs = 200, aborted = () => false } = opts;
  const f = opts.fetchImpl ?? fetch;
  const deadline = Date.now() + timeoutMs;
  let lastErr: unknown;
  while (Date.now() < deadline) {
    if (aborted()) throw new Error("process exited before the debugger came up");
    try {
      const res = await f(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(Math.max(500, intervalMs * 5)),
      });
      if (res.ok) {
        const body = (await res.json()) as DebuggerVersion;
        if (body && typeof body.Browser === "string") return body;
      }
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`debugger on port ${port} did not answer within ${timeoutMs} ms: ${String(lastErr)}`);
}
