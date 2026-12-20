/**
 * 3D match player page: openVaim's map and models (served by Coach from the user's install), the whole match from
 * the own eyes, the worst moments marked. Nothing is recorded or saved.
 * J/K previous/next mistake, Space play, 1-3 speed, ←/→ 1 s (Shift: 5 s), Esc closes.
 */
import { keyAction } from "../keys.js";
import { Hud } from "./hud.js";
import { Motion } from "./motion.js";
import { PovMatch, PovSetup, type PovMark } from "./scene.js";
import { Stage } from "./stage.js";

/** The picture stops this long at first sight of a marked enemy. */
const FREEZE_MS = 1500;

/** openVaim's look: condensed capitals, its red, slanted buttons. Bahnschrift comes with Windows. */
const CSS = `
:root{--red:#ff4655;--ink:#0f1318;--text:#ece8e1;--dim:#9aa3ad;--edge:rgba(236,232,225,.18)}
html,body{margin:0;height:100%;background:#000;color:var(--text);font:15px/1.2 Bahnschrift,"Segoe UI",system-ui,sans-serif;font-stretch:semi-condensed;overflow:hidden}
#stage{position:fixed;inset:0}
#stage canvas{position:absolute;display:block}
#msg{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;pointer-events:none}
#ui{position:fixed;left:0;right:0;bottom:0;box-sizing:border-box;padding:70px 24px 16px;background:linear-gradient(transparent,rgba(8,11,15,.82) 45%,rgba(8,11,15,.95));display:flex;flex-direction:column;gap:12px}
#card{align-self:flex-start;max-width:min(720px,90vw);box-sizing:border-box;padding:10px 18px 12px 16px;background:rgba(15,19,24,.9);border-left:4px solid var(--red);transition:opacity .15s}
#card small{display:block;color:var(--red);font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
#card b{display:block}
#card b::first-letter{text-transform:uppercase}
#card b{margin-top:2px;font-size:24px}
.row{display:flex;gap:10px;align-items:center}
.row.side{flex:1 1 0}
.row.end{justify-content:flex-end}
button{font:inherit;color:inherit;cursor:pointer;border:0}
.row button{height:36px;padding:0 18px;background:rgba(236,232,225,.1);font-weight:700;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;transform:skewX(-8deg)}
.row button>span{display:inline-block;transform:skewX(8deg)}
.row button:hover{background:rgba(236,232,225,.22)}
.row button:focus-visible,#line button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.row button.main,.row button[aria-pressed=true]{background:var(--red);color:#fff}
.row button.main:hover{background:#ff6370}
.row button:disabled{opacity:.45;cursor:default}
#play{min-width:104px}
#speeds{display:flex;gap:2px}
#speeds button{padding:0 12px}
#where{font-weight:700;font-size:17px;white-space:nowrap;font-variant-numeric:tabular-nums}
#note{color:var(--dim)}
#line{position:relative;height:44px;cursor:pointer;touch-action:none}
#line .r{position:absolute;top:20px;height:16px;box-sizing:border-box;border-right:2px solid var(--ink);background:rgba(236,232,225,.16)}
#line .r:hover{background:rgba(236,232,225,.26)}
#line .r.now{background:rgba(236,232,225,.38)}
#line .n{position:absolute;top:0;font-size:12px;font-weight:600;color:var(--dim);transform:translateX(-50%);white-space:nowrap;pointer-events:none}
#line .n.now{color:#fff}
#line .fight{position:absolute;top:26px;height:4px;background:rgba(236,232,225,.6);min-width:3px}
#line .bad{position:absolute;top:15px;width:14px;height:26px;margin-left:-7px;padding:0;background:var(--red);box-shadow:0 0 0 2px var(--ink);transform:skewX(-8deg);z-index:1}
#line .bad:hover{background:#ff8791}
#line .bad.done{background:#3ddc84}
#line u{position:absolute;top:12px;height:32px;width:3px;margin-left:-1px;background:#fff;box-shadow:0 0 0 1px var(--ink);z-index:2;pointer-events:none}
@media(max-width:1180px){#keys{display:none}}
#keys{color:var(--dim);font-size:13px;white-space:nowrap}
`;

const get = async (name: string) => {
  const r = await fetch(name);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.arrayBuffer();
};
const json = async (name: string): Promise<unknown> => JSON.parse(new TextDecoder().decode(await get(name)));
const post = async (path: string, body = "") => {
  const r = await fetch(path, { method: "POST", body });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Node[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

async function run(): Promise<void> {
  const area = el("div", { id: "stage" });
  const msg = el("div", { id: "msg", textContent: "Loading…" });
  const ui = el("div", { id: "ui" });
  document.head.append(el("style", { textContent: CSS }));
  document.body.append(area, msg, ui);
  const warn = (m: string) => void post("log", m).catch(() => {});

  const setup = PovSetup.parse(await json("setup.json"));
  const { view } = setup.look;
  const stage = new Stage(setup, get, warn);
  const overlay = el("canvas");
  const ctx = overlay.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  area.append(stage.canvas, overlay);
  const hud = new Hud(ctx, setup.look.crosshair, { perHeight: 1 / view.height, stretch: view.hudStretch });
  let size = { w: 0, h: 0 };
  const fit = () => {
    // A 16:9 screen inside the window, and the picture inside that, as the game would show it.
    const sh = Math.min(area.clientHeight, (area.clientWidth * 9) / 16);
    const w = ((sh * 16) / 9) * view.w;
    const h = sh * view.h;
    const dpr = globalThis.devicePixelRatio || 1;
    size = { w: Math.round(w * dpr), h: Math.round(h * dpr) };
    for (const c of [stage.canvas, overlay]) {
      Object.assign(c.style, { width: `${w}px`, height: `${h}px`, left: `${(area.clientWidth - w) / 2}px`, top: `${(area.clientHeight - h) / 2}px` });
    }
    stage.resize(size.w, size.h);
    overlay.width = size.w;
    overlay.height = size.h;
  };
  addEventListener("resize", fit);
  fit();

  const map = stage.loadMap();
  map.catch(() => {}); // awaited below
  const data = PovMatch.parse(await json("match.json"));
  const motion = new Motion(new Float32Array(await get("motion.bin")), data.motion);
  const tops = data.marks.filter((m) => m.top).sort((a, b) => a.sight - b.sight);
  const first = data.marks.find((m) => m.id === data.startId) ?? tops[0];
  const start = data.rounds[0]?.start ?? 0;
  const end = data.rounds.at(-1)?.end ?? 0;

  let t = first?.from ?? start;
  let playing = true;
  let speed = Math.max(...setup.speeds);
  /** Milliseconds left of the stop at first sight, and the mark it belongs to. */
  let stop = 0;
  let stopped: PovMark | null = null;
  const markAt = (): PovMark | null => data.marks.find((m) => m.top && t >= m.from && t <= m.to + 1000) ?? null;
  /** What "Train this" drills: the marked mistake, else the fight closest to now in this round. */
  const fightAt = (): PovMark | null => {
    const r = data.rounds.find((x) => t >= x.start && t < x.end);
    const gap = (m: PovMark) => Math.max(m.from - t, t - m.to, 0);
    return markAt() ?? data.marks.filter((m) => r && m.sight >= r.start && m.sight < r.end).sort((a, b) => gap(a) - gap(b))[0] ?? null;
  };

  const seek = (to: number, play = playing) => {
    t = Math.min(end - 1, Math.max(start, to));
    stop = 0;
    stopped = null;
    playing = play;
    sync();
  };
  const jump = (dir: 1 | -1) => {
    const m = dir > 0 ? tops.find((x) => x.from > t + 1) : tops.findLast((x) => x.from < t - 1500);
    if (m) seek(m.from, true);
  };
  const button = (text: string, title: string, on: () => void) => {
    const b = el("button", { title, type: "button" }, el("span", { textContent: text }));
    b.onclick = () => {
      on();
      b.blur(); // so Space keeps meaning play / pause
    };
    return b;
  };
  const label = (b: HTMLButtonElement, text: string) => {
    if (b.textContent !== text) b.replaceChildren(el("span", { textContent: text }));
  };
  const toggle = () => {
    playing = !playing;
    sync();
  };
  const setSpeed = (n: number) => {
    speed = setup.speeds[n] ?? speed;
    sync();
  };
  const bPlay = button("Pause", "Play / pause (Space)", toggle);
  const bSpeed = setup.speeds.map((s, n) => button(`${s}×`, `Speed (${n + 1})`, () => setSpeed(n)));
  const bDone = button("Got it", "Mark this moment as watched", () => {
    const m = markAt();
    if (!m) return;
    post(`reviewed/${encodeURIComponent(m.id)}`).then(
      () => {
        m.reviewed = true;
        sync();
      },
      (e: unknown) => warn(`not saved: ${String(e)}`),
    );
  });
  const where = el("span", { id: "where" });
  const note = el("span", { id: "note" });
  note.setAttribute("role", "status");
  const when = el("small");
  const what = el("b");
  const card = el("div", { id: "card" }, when, what);
  const train = (what: string) => {
    playing = false;
    bTrain.disabled = bDeaths.disabled = true;
    note.textContent = "Building your drill…";
    post(what).then(
      () => (note.textContent = "Drill started in openVaim"),
      (e: unknown) => {
        bTrain.disabled = bDeaths.disabled = false;
        note.textContent = "Could not start the drill. Is openVaim open?";
        warn(`train: ${String(e)}`);
      },
    );
  };
  const bTrain = button("Train this", "Play this exact fight as a drill in openVaim", () => {
    const m = fightAt();
    if (m) train(`train/${encodeURIComponent(m.id)}`);
  });
  const bDeaths = button("All my deaths", "Replay every death of this match, one after the other", () => train("deaths"));
  const line = el("div", { id: "line" });
  const head = el("u");
  bPlay.id = "play";
  bTrain.classList.add("main");
  ui.append(
    card,
    line,
    el("div", { className: "row" },
      el("div", { className: "row side" }, where, el("span", { id: "keys", textContent: "J / K mistakes · Space play · ← → skip" })),
      el("div", { className: "row" }, button("◀ Mistake", "Previous mistake (J)", () => jump(-1)), bPlay, button("Mistake ▶", "Next mistake (K)", () => jump(1)), el("div", { id: "speeds" }, ...bSpeed)),
      el("div", { className: "row side end" }, note, bDone, bDeaths, bTrain, button("Close", "Close (Esc)", () => window.close()))),
  );

  let shown: PovMatch["rounds"][number] | null = null;
  const round = () => stage.round(t);
  // The whole match at true length: one block per round, a red pin per mistake, a thin bar per other fight.
  const pct = (x: number) => `${((Math.min(end, Math.max(start, x)) - start) / Math.max(1, end - start)) * 100}%`;
  const at = <T extends HTMLElement>(e: T, left: number, right?: number): T => {
    e.style.left = pct(left);
    if (right !== undefined) e.style.width = `${((right - left) / Math.max(1, end - start)) * 100}%`;
    return e;
  };
  const blocks = data.rounds.map((r) => ({
    r,
    parts: [at(el("div", { className: "r", title: `Round ${r.round + 1}, ${clock(r.end - r.start)} long` }), r.start, r.end), at(el("span", { className: "n", textContent: `R${r.round + 1}` }), (r.start + r.end) / 2)],
  }));
  const pins = tops.map((m) => {
    const b = at(button("", m.line, () => seek(m.from, true)), m.sight);
    b.className = "bad";
    b.setAttribute("aria-label", m.line);
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    return { m, b };
  });
  line.append(...blocks.flatMap((b) => b.parts), ...data.marks.filter((m) => !m.top).map((m) => at(el("i", { className: "fight", title: m.line }), m.sight, m.to)), ...pins.map((p) => p.b), head);
  let carded: PovMark | null = null;
  const sync = () => {
    const r = round();
    if (r !== shown) {
      shown = r;
      for (const b of blocks) for (const p of b.parts) p.classList.toggle("now", b.r === r);
    }
    label(bPlay, playing ? "Pause" : "Play");
    bSpeed.forEach((b, n) => b.setAttribute("aria-pressed", String(setup.speeds[n] === speed)));
    const m = markAt();
    bDone.style.visibility = m ? "visible" : "hidden";
    bTrain.style.visibility = fightAt() ? "visible" : "hidden";
    for (const p of pins) p.b.classList.toggle("done", p.m.reviewed);
    bDone.disabled = !!m?.reviewed;
    label(bDone, m?.reviewed ? "✓ Got it" : "Got it");
    card.style.opacity = m ? "1" : "0";
    if (m && m !== carded) {
      carded = m;
      // "R8 0:47 · what happened · lost"
      const [at0 = "", ...rest] = m.line.split(" · ");
      when.textContent = `Mistake ${tops.indexOf(m) + 1} of ${tops.length} · ${at0}`;
      what.textContent = rest.join(" · ");
    }
  };
  const scrub = (e: PointerEvent) => {
    const b = line.getBoundingClientRect();
    seek(start + Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * (end - start));
  };
  line.addEventListener("pointerdown", (e) => {
    line.setPointerCapture(e.pointerId);
    scrub(e);
  });
  line.addEventListener("pointermove", (e) => {
    if (line.hasPointerCapture(e.pointerId)) scrub(e);
  });
  addEventListener("keydown", (e) => {
    const a = keyAction(e.key);
    if (e.key === "Escape") window.close();
    if (!a) return;
    e.preventDefault();
    if (a.kind === "prev") jump(-1);
    else if (a.kind === "next") jump(1);
    else if (a.kind === "toggle") toggle();
    else if (a.kind === "speed") setSpeed(a.index);
    else if (a.kind === "seek") seek(t + a.deltaMs * (e.shiftKey ? 5 : 1));
  });

  await Promise.all([map, stage.loadMatch(data, motion, t)]);
  msg.remove();
  await post("ready", String(Math.round(performance.now())));
  sync();

  let last = performance.now();
  let failed = false;
  const frame = (now: number) => {
    const dt = Math.min(100, now - last);
    last = now;
    if (playing && stop > 0) stop -= dt;
    else if (playing) {
      const next = Math.min(end - 1, t + dt * speed);
      const m = tops.find((x) => x !== stopped && x.sight > t - 1 && x.sight <= next);
      if (m) stop = FREEZE_MS;
      if (m) stopped = m;
      t = m ? m.sight : next;
      if (t >= end - 1) playing = false;
    }
    const r = round();
    head.style.left = pct(t);
    where.textContent = `Round ${r.round + 1} of ${data.rounds.length} · ${clock(t - r.start)}`;
    sync();
    try {
      // Also shown while paused right on the moment.
      const frozen = !!stopped && t === stopped.sight;
      const s = stage.draw(t, frozen ? stopped : markAt(), frozen, size.w, size.h);
      if (s) hud.draw(s, size.w, size.h);
    } catch (e) {
      if (!failed) warn(`draw: ${String(e)}`);
      failed = true;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

run().catch((e: unknown) => post("error", e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e)));
