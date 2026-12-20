/**
 * Canary CLI (ARCHITECTURE §11), bundled to dist/canary.mjs.
 *
 *   canary run [--openvaim-exe <path> | --openvaim-repo <owner/name>] [--vrfkit-exe <path> | --vrfkit-repo <owner/name>]
 *              [--adapter <adapter.js>] [--out <dir>] [--break-probe <feature>]
 *   canary parser-manifest --dir <packDir> --version <vrfkitVersion>
 *
 * Exit 1 = red. Writes <out>/result.json, <out>/summary.md, <out>/openvaim.png and, under Actions,
 * the job summary and the step outputs status / openvaim_release / vrfkit_release.
 */
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { Feature } from "@vaim-coach/contracts";
import { download, latestRelease, pickAsset } from "./github.js";
import { buildManifest } from "./parser-pack.js";
import { collectFeatures, freePort, killTree, launchWithDebugPort } from "./probe-run.js";
import { evaluateMatrix, overall, summaryMarkdown, type CanaryResult } from "./verdict.js";
import { checkVrfkit } from "./vrfkit.js";

const log = (msg: string) => process.stderr.write(`[canary] ${msg}\n`);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 500);

async function findFile(dir: string, re: RegExp): Promise<string | null> {
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile() && re.test(e.name)) return join(e.parentPath, e.name);
  }
  return null;
}

/** An installer asset (e.g. openVaim-Setup.exe), as opposed to a portable exe or zip. */
const isInstaller = (name: string) => /setup.*\.exe$/i.test(name);

/** The app's own exe in an install folder: one matching the pattern, else the only top-level exe that is not an uninstaller or helper. */
async function findAppExe(dir: string, re: RegExp): Promise<string | null> {
  const helper = /^(uninstall|elevate)/i;
  const top = (await readdir(dir, { withFileTypes: true })).filter((e) => e.isFile() && /\.exe$/i.test(e.name) && !helper.test(e.name));
  const hit = top.find((e) => re.test(e.name)) ?? (top.length === 1 ? top[0] : undefined);
  return hit ? join(dir, hit.name) : null;
}

/** Download the release asset; unzip or silently install it if needed (tar ships with Windows); return the app exe. */
async function fetchExe(repo: string, assetPattern: string, exePattern: RegExp, work: string, token?: string): Promise<{ exe: string; release: string }> {
  const rel = await latestRelease(repo, token);
  const asset = pickAsset(rel.assets, assetPattern);
  if (!asset) throw new Error(`${repo} ${rel.tag_name}: no asset matches /${assetPattern}/i (have: ${rel.assets.map((a) => a.name).join(", ")})`);
  const dir = join(work, repo.replace("/", "_"));
  await mkdir(dir, { recursive: true });
  const file = join(dir, asset.name);
  log(`downloading ${repo} ${rel.tag_name} ${asset.name}`);
  await download(asset.browser_download_url, file, token);
  let exe: string | null;
  if (/\.zip$/i.test(asset.name)) {
    const x = spawnSync("tar", ["-xf", file, "-C", dir], { stdio: "inherit" });
    if (x.status !== 0) throw new Error(`unzip ${asset.name} failed`);
    exe = await findFile(dir, exePattern);
  } else if (isInstaller(asset.name)) {
    // electron-builder NSIS installer: silent per-user install into a throwaway folder (/D must be last).
    const app = join(dir, "app");
    log(`installing ${asset.name} into ${app}`);
    const x = spawnSync(file, ["/S", `/D=${app}`], { stdio: "inherit", timeout: 300_000 });
    if (x.status !== 0) throw new Error(`silent install of ${asset.name} failed (exit ${x.status ?? x.signal})`);
    exe = await findAppExe(app, exePattern);
  } else {
    exe = exePattern.test(asset.name) ? file : await findFile(dir, exePattern);
  }
  if (!exe) throw new Error(`${repo} ${rel.tag_name}: no file matches ${exePattern} in ${asset.name}`);
  return { exe, release: `${repo}@${rel.tag_name}` };
}

async function run(argv: string[]): Promise<number> {
  const { values: a } = parseArgs({
    args: argv,
    options: {
      "openvaim-exe": { type: "string" },
      "openvaim-repo": { type: "string" },
      "openvaim-asset": { type: "string", default: "portable|setup.*\\.exe$" },
      "openvaim-exe-name": { type: "string", default: "^openvaim.*\\.exe$" },
      "vrfkit-exe": { type: "string" },
      "vrfkit-repo": { type: "string" },
      "vrfkit-asset": { type: "string", default: "windows-x64\\.zip$" },
      adapter: { type: "string", default: "packages/adapter-openvaim/dist/adapter.js" },
      out: { type: "string", default: "canary-out" },
      "timeout-ms": { type: "string", default: "120000" },
      "settle-ms": { type: "string", default: "30000" },
      "break-probe": { type: "string" },
    },
  });
  const out = resolve(a.out);
  await mkdir(out, { recursive: true });
  const work = await mkdtemp(join(tmpdir(), "vaim-canary-"));
  const token = process.env["GITHUB_TOKEN"] || undefined;
  const result: Omit<CanaryResult, "ok"> = {
    startedAt: new Date().toISOString(),
    openVaim: { status: "skipped", release: null, adapterVersion: null, openVaimVersion: null, matrix: {}, verdict: null, screenshot: null, error: null },
    vrfkit: { status: "skipped", release: null, sha256: null, detail: "not configured (set VRFKIT_REPO or --vrfkit-exe)" },
  };

  // ── openVaim: launch with a temp profile, inject the adapter, every probe must pass ──
  if (a["openvaim-exe"] || a["openvaim-repo"]) {
    const ov = result.openVaim;
    const profile = join(work, "aim-profile"); // rule 9: never the real profile
    await mkdir(profile, { recursive: true });
    let child: ReturnType<typeof launchWithDebugPort> | null = null;
    try {
      const adapterSource = await readFile(resolve(a.adapter), "utf8");
      let exe = a["openvaim-exe"];
      if (!exe) {
        const got = await fetchExe(a["openvaim-repo"] as string, a["openvaim-asset"], new RegExp(a["openvaim-exe-name"], "i"), work, token);
        exe = got.exe;
        ov.release = got.release;
      }
      const port = await freePort();
      log(`launching ${exe} on debug port ${port}, AIM_PROFILE=${profile}`);
      child = launchWithDebugPort(exe, port, { ...process.env, AIM_PROFILE: profile });
      const exited = new Promise<void>((r) => child?.once("exit", () => r()));
      const probe = await Promise.race([
        collectFeatures({ port, adapterSource, timeoutMs: Number(a["timeout-ms"]), settleMs: Number(a["settle-ms"]), screenshotPath: join(out, "openvaim.png"), log }),
        exited.then(() => { throw new Error("openVaim exited before the adapter reported"); }),
      ]);
      ov.adapterVersion = probe.adapterVersion;
      ov.openVaimVersion = probe.openVaimVersion;
      ov.screenshot = probe.screenshot;
      ov.matrix = probe.matrix ?? {};
      const broken = a["break-probe"];
      if (broken) {
        const f = Feature.parse(broken);
        ov.matrix = { ...ov.matrix, [f]: { ok: false, detail: "deliberately broken by --break-probe (canary drill)" } };
      }
      if (!probe.matrix) ov.error = `adapter never reported a feature matrix (${probe.adapterLogs.slice(-3).join(" | ") || "no adapter logs"})`;
      ov.verdict = evaluateMatrix(ov.matrix);
      ov.status = ov.verdict.ok ? "pass" : "fail";
      if (probe.adapterLogs.length) await writeFile(join(out, "adapter.log"), probe.adapterLogs.join("\n") + "\n");
    } catch (e) {
      ov.status = "fail";
      ov.error = errText(e);
    } finally {
      if (child) killTree(child);
    }
  } else {
    result.openVaim.error = "not configured (set --openvaim-repo or --openvaim-exe)";
  }

  // ── vrfkit: latest binary must start; golden replays run where the private fixtures exist ──
  if (a["vrfkit-exe"] || a["vrfkit-repo"]) {
    const vk = result.vrfkit;
    try {
      let exe = a["vrfkit-exe"];
      if (!exe) {
        const got = await fetchExe(a["vrfkit-repo"] as string, a["vrfkit-asset"], /vrfkit.*\.exe$|^vrfkit$/i, work, token);
        exe = got.exe;
        vk.release = got.release;
      }
      const c = await checkVrfkit(exe);
      vk.sha256 = c.sha256;
      vk.detail = c.detail;
      vk.status = c.ok ? "pass" : "fail";
    } catch (e) {
      vk.status = "fail";
      vk.detail = errText(e);
    }
  }

  const final: CanaryResult = { ok: overall(result), ...result };
  const md = summaryMarkdown(final);
  await writeFile(join(out, "result.json"), JSON.stringify(final, null, 2) + "\n");
  await writeFile(join(out, "summary.md"), md);
  const ghSummary = process.env["GITHUB_STEP_SUMMARY"];
  if (ghSummary) await appendFile(ghSummary, md);
  const ghOut = process.env["GITHUB_OUTPUT"];
  if (ghOut) {
    await appendFile(ghOut, `status=${final.ok ? "green" : "red"}\nopenvaim_release=${final.openVaim.release ?? ""}\nvrfkit_release=${final.vrfkit.release ?? ""}\n`);
  }
  process.stdout.write(md);
  await rm(work, { recursive: true, force: true }).catch(() => {});
  return final.ok ? 0 : 1;
}

async function parserManifest(argv: string[]): Promise<number> {
  const { values } = parseArgs({ args: argv, options: { dir: { type: "string" }, version: { type: "string" } } });
  if (!values.dir || !values.version) throw new Error("parser-manifest needs --dir and --version");
  const manifest = await buildManifest(resolve(values.dir), values.version);
  await writeFile(join(resolve(values.dir), "parser-pack.json"), JSON.stringify(manifest, null, 2) + "\n");
  process.stdout.write(`parser-pack.json: vrfkit ${manifest.vrfkitVersion} sha256 ${manifest.vrfkitSha256}, ${manifest.files.length} files\n`);
  return 0;
}

const [cmd = "run", ...rest] = process.argv.slice(2);
const main = cmd === "parser-manifest" ? parserManifest : cmd === "run" ? run : null;
if (!main) {
  log(`unknown command ${cmd}`);
  process.exit(2);
}
main(rest).then(
  (code) => process.exit(code),
  (e: unknown) => { log(errText(e)); process.exit(2); },
);
