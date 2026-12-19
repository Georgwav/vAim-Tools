#!/usr/bin/env node
// Stand-in for openVaim.exe in tests. It is a real Chromium (headless) behind a tiny wrapper so
// the bridge talks real CDP, plus the one behaviour that matters for §4.4: a "quick update"
// that relaunches itself with spawn(exe, []) and so drops --remote-debugging-port.
//
// Control is by files in FAKE_REG (cross-platform, no signals):
//   <pid>.json   written on start: { pid, args, profile }
//   <pid>.close  test asks for a graceful close (like WM_CLOSE) → writes <pid>.flushed, exits
//   <pid>.update test asks for a quick update → spawns itself with no args, exits
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const reg = process.env.FAKE_REG;
const chrome = process.env.FAKE_CHROME;
const url = process.env.FAKE_URL;
const profile = process.env.AIM_PROFILE;
if (!reg || !chrome || !url || !profile) {
  console.error("fake-openvaim: FAKE_REG, FAKE_CHROME, FAKE_URL and AIM_PROFILE are required");
  process.exit(2);
}
const args = process.argv.slice(2);
const me = path.join(reg, `${process.pid}.json`);
fs.writeFileSync(me, JSON.stringify({ pid: process.pid, args, profile }));

const portArg = args.find((a) => a.startsWith("--remote-debugging-port="));
const userData = fs.mkdtempSync(path.join(profile, "chrome-"));
const chromeArgs = [
  "--headless=new",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-gpu",
  `--user-data-dir=${userData}`,
  ...(os.platform() === "linux" ? ["--no-sandbox"] : []),
  ...(portArg ? [portArg, "--remote-debugging-address=127.0.0.1"] : []),
  url,
];
const child = spawn(chrome, chromeArgs, { stdio: "ignore" });

let done = false;
function exit(code) {
  if (done) return;
  done = true;
  try { child.kill(); } catch { /* already gone */ }
  try { fs.rmSync(me, { force: true }); } catch { /* already gone */ }
  setTimeout(() => process.exit(code), 100);
}
child.on("exit", () => exit(0));

const timer = setInterval(() => {
  const base = path.join(reg, String(process.pid));
  if (fs.existsSync(`${base}.close`)) {
    fs.writeFileSync(`${base}.flushed`, "1");
    clearInterval(timer);
    exit(0);
  } else if (fs.existsSync(`${base}.update`)) {
    clearInterval(timer);
    // Mirrors openVaim's patch-apply.cjs: spawn(exe, []) — our launch args are gone.
    const next = spawn(process.execPath, [process.argv[1]], { detached: true, stdio: "ignore", env: process.env });
    next.unref();
    exit(0);
  }
}, 100);
