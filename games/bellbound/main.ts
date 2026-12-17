import { checkpoint, fits, indexIn } from "../../src/checkpoint.ts";
import { Run, clamp, cooldown, seconds } from "./game.ts";
import { gardens } from "./gardens.ts";
import { View } from "./view.ts";
import { Controls } from "./input.ts";
import { Sound } from "./sound.ts";
import { drawMap } from "./map.ts";
import { collected, costume, readRecords, save, scarves } from "./records.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const icon = (id: string, cls = "") =>
  `<svg aria-hidden="true" class="${cls}"><use href="#i-${id}"/></svg>`;
const canvas = el<HTMLCanvasElement>("scene");
const overlay = el("overlay"),
  buttons = el("buttons"),
  content = el("content");
const sound = new Sound(),
  controls = new Controls();
const records = readRecords();
const reduce = matchMedia("(prefers-reduced-motion:reduce)");
const current = () => (mode === "play" ? run : undefined);
let run = new Run(Math.min(records.length, gardens.length - 1));
type Mode = "title" | "play" | "pause" | "won" | "list" | "restart" | "exit";
let mode: Mode = "title";
let notice = "",
  remaining = 0,
  mapUpdate = 0;
let view: View;

function journey(g: Run) {
  const { flight, ground, checkpoint, cues, queued, ...state } = g;
  return {
    ...state,
    ground: ground.id,
    checkpoint: checkpoint.id,
    flight: flight ? { ...flight, to: flight.to.id } : undefined,
  };
}
const session = checkpoint("bellbound", () =>
  ["play", "pause", "restart", "exit"].includes(mode) && !run.won ? journey(run) : null,
);
function restoreGarden() {
  const data = session.initial;
  if (!data || !indexIn(data.level, gardens)) return false;
  const g = new Run(data.level);
  if (
    !fits(data, journey(g)) ||
    data.won ||
    data.steps.length !== g.steps.length ||
    !data.steps.every((s, i) => fits(s, g.steps[i]) && s.id === i && s.kind === g.steps[i].kind) ||
    !indexIn(data.ground, g.steps) ||
    !indexIn(data.checkpoint, g.steps) ||
    (data.flight !== undefined &&
      (!fits(data.flight, { x: 0, y: 0, z: 0, duration: 0, elapsed: 0 }) ||
        !indexIn(data.flight.to, g.steps)))
  )
    return false;
  const { ground, checkpoint, flight, ...state } = data;
  for (const key of Object.keys(g))
    if (Object.hasOwn(state, key)) Object.assign(g, { [key]: state[key as keyof typeof state] });
  g.ground = g.steps[ground];
  g.checkpoint = g.steps[checkpoint];
  if (flight) g.flight = { ...flight, to: g.steps[flight.to] };
  run = g;
  view.load(run, costume(records));
  view.enter(false, true);
  change("play");
  updateHud(0);
  view.draw(run, 0, controls.get());
  pause();
  return true;
}
function change(to: Mode) {
  mode = to;
  session.save();
  controls.clear();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  document.body.dataset.mode = to;
  overlay.hidden = to === "title" || to === "play";
  el("tools").hidden = !overlay.hidden;
}
function feedback(text: string, duration = 2.35) {
  notice = text;
  remaining = duration;
}
function action(name: string, fn: () => void, graphic?: string, primary = false) {
  const button = document.createElement("button");
  button.innerHTML = (graphic ? icon(graphic) : "") + name;
  if (primary) button.className = "primary";
  button.onclick = fn;
  buttons.append(button);
}
function panel(to: Mode, small: string, title: string, body: string) {
  change(to);
  el("heading").textContent = title;
  el("kicker").textContent = small;
  content.innerHTML = body;
  buttons.replaceChildren();
  overlay.scrollTop = 0;
}
function choose() {
  panel(
    "list",
    "Bellbound",
    "Gardens",
    `<p>Finish a garden to open the next one.</p><div id="list"></div>`,
  );
  gardens.forEach((g, i) => {
    const r = records[i],
      locked = i > records.length;
    const b = document.createElement("button");
    b.disabled = locked;
    if (i === run.level) b.dataset.picked = "";
    const info = locked
      ? icon("lock")
      : r
        ? `${icon("wing", "blue")} ${r.wings}/3 · ${seconds(r.time)}${r.clean ? " ✓" : ""}`
        : "Play now";
    b.innerHTML = `${i + 1}. ${g.name}<small>${info}</small>`;
    b.onclick = () => start(i, true);
    el("list").append(b);
  });
  const total = collected(records);
  content.insertAdjacentHTML(
    "beforeend",
    `<p><b>${total}/18 butterflies</b> · ${scarves[costume(records)]} scarf</p><p>${total < 18 ? "Earn a new scarf every six butterflies." : "All scarf colors earned!"} ✓ marks a run with no falls.</p>`,
  );
  action("Back", title, "back");
}
function newRun(level: number) {
  run = new Run(level);
  view.load(run, costume(records));
  remaining = 0;
  mapUpdate = 0;
}
function title() {
  newRun(run.level);
  change("title");
  view.enter(true);
  el("choose").querySelector("span")!.textContent = gardens[run.level].name;
  el("play").querySelector("span")!.textContent = records.length ? "Play again" : "Play";
  if (records.length && run.level === records.length)
    el("play").querySelector("span")!.textContent = "Continue";
}
function start(level: number, instant = false) {
  if (mode !== "title") newRun(level);
  sound.enable();
  sound.play("menu");
  change("play");
  view.enter(false, instant || reduce.matches);
  if (level > 0) feedback(gardens[level].tip, 5.45);
  else if (!records.length)
    feedback(
      controls.touch
        ? "Drag to steer or tap a nearby island. Hops are automatic."
        : "Hold WASD or arrows to hop. You can also click a nearby island.",
      5,
    );
  updateHud(0);
}
function resume() {
  change("play");
  sound.enable();
}
function pause() {
  if (mode !== "play") return;
  panel(
    "pause",
    `Garden ${run.level + 1} · ${gardens[run.level].name}`,
    "Paused",
    `<canvas class="chart" id="chart" width="400" height="400" aria-label="Garden map"></canvas>
     <p><b>Move</b> with WASD, arrows or a drag. You can also tap a white-rimmed island.</p>
     <p><b>Chime</b> with Space or the bell button. Ring all three gold bells, then reach the gate at the top of the map.</p>
     <p>${run.level === 0 ? "Collect blue butterflies to unlock scarf colors." : gardens[run.level].tip}</p>`,
  );
  drawMap(el<HTMLCanvasElement>("chart"), run);
  action("Resume", resume, "play", true);
  action("Restart", () => confirmLeave(false), "again");
  action("Title", () => confirmLeave(true), "back");
}
function confirmLeave(leaving: boolean) {
  panel(
    leaving ? "exit" : "restart",
    gardens[run.level].name,
    leaving ? "Leave garden?" : "Restart garden?",
    "You’ll lose progress on this run. Your saved records will stay.",
  );
  action("Keep playing", resume, "play", true);
  if (leaving) action("Leave garden", title, "back");
  else action("Restart", () => start(run.level, true), "again");
}
function finish() {
  const prior = records[run.level];
  const oldCostume = costume(records);
  const saved = save(records, run);
  const next = run.level + 1;
  const last = next === gardens.length;
  const total = collected(records);
  const message = last
    ? `All six gardens are awake. You’ve found ${total} of 18 butterflies.`
    : `${gardens[next].name} is open.`;
  const newLook =
    oldCostume !== costume(records) ? `<p>${scarves[costume(records)]} scarf unlocked!</p>` : "";
  panel(
    "won",
    gardens[run.level].name,
    last ? "Valley restored!" : "Garden restored!",
    `<div class="stats">${icon("bell", "gold")}3/3 &nbsp; ${icon("wing", "blue")}${run.wings}/3 &nbsp; ${seconds(run.time)}</div>
    <p>${!run.falls ? "No falls ✓" : run.falls === 1 ? "One fall" : run.falls + " falls"} · ${prior && prior.time > run.time ? "New best time!" : "Best " + seconds(records[run.level].time)}</p>
    <p>${message}</p>${newLook}${saved ? "" : "<p>Records are available for this session only.</p>"}`,
  );
  if (!last) action("Next garden", () => start(next, true), "play", true);
  action("Gardens", choose, "grid", last);
  action("Replay", () => start(run.level, true), "again");
  action("Title", title, "back");
}
function chime() {
  if (mode !== "play") return;
  sound.enable();
  run.chime();
}
function updateHud(dt: number) {
  remaining -= dt;
  let text = remaining > 0 ? notice : "";
  const s = run.ground;
  if (!run.started && !text) text = gardens[run.level].tip;
  if (!run.flight && !run.stun) {
    if (s.kind === "bell" && !s.lit)
      text = controls.touch
        ? "Tap Chime to ring the bell!"
        : "Press Space or click Chime to ring the bell!";
    else if (s.sinking) text = `Sinking in ${s.sinking.toFixed(1)}s · Keep moving!`;
    else if (s.kind === "lily" && !text) text = "Hold toward shore to leap when it’s close.";
    else if (s.wisp && !s.disabled) text = "Chime to repel the wisp!";
    else if (run.bells === 3 && !text) text = "Cross the golden stone to the moon gate.";
  }
  const labels: Record<string, string> = {
    hint: text,
    count: run.bells + "/3",
    wings: run.wings + "/3",
    clock: seconds(run.time),
  };
  for (const [id, value] of Object.entries(labels))
    if (el(id).textContent !== value) el(id).textContent = value;
  const ch = el("chime");
  ch.style.setProperty("--power", 100 - (100 * run.charge) / cooldown + "%");
  ch.classList.toggle(
    "ready",
    !run.flight && !run.charge && ((s.kind === "bell" && !s.lit) || (s.wisp && !s.disabled)),
  );
  if ((mapUpdate -= dt) <= 0) {
    drawMap(el<HTMLCanvasElement>("map"), run);
    mapUpdate = 0.065;
  }
}
function consume() {
  for (const cue of run.cues) {
    sound.play(cue);
    switch (cue) {
      case "bell":
      case "open":
        view.pulse(run);
        view.sparkle(run, false);
        feedback(
          cue === "open"
            ? "Moon gate open! Follow the gold path."
            : `${run.bells} of 3 bells ringing`,
        );
        break;
      case "chime":
        view.pulse(run);
        break;
      case "jump":
        controls.goal = undefined;
        break;
      case "land":
        controls.stopAtBell(run);
        controls.hover = undefined;
        break;
      case "wing":
        view.sparkle(run, true);
        feedback(`Butterfly found · ${run.wings}/3`);
        break;
      case "lost":
        controls.clear();
        feedback("Back at the last checkpoint. You kept your finds.");
        break;
      case "finish":
        finish();
        break;
    }
  }
  run.cues.length = 0;
}
function mute() {
  sound.muted = !sound.muted;
  sound.enable();
  el("mute").innerHTML = icon(sound.muted ? "mute" : "sound");
  el("mute").setAttribute("aria-label", sound.muted ? "Unmute sound" : "Mute sound");
  try {
    localStorage.setItem("bellbound-muted", String(sound.muted));
  } catch {}
}
function full() {
  if (!document.fullscreenEnabled) return;
  void (
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  ).catch(() => {});
}
function onKey(e: KeyboardEvent) {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  const code = e.code;
  if (code === "KeyM" || code === "KeyF") {
    if (!e.repeat) (code === "KeyM" ? mute : full)();
    return;
  }
  if (code === "Escape" || code === "KeyP") {
    if (e.repeat) return;
    if (mode === "play") pause();
    else if (mode === "pause") resume();
    else if (mode === "list" || mode === "won") title();
    else if (mode === "restart" || mode === "exit") {
      resume();
      pause();
    }
    return;
  }
  if (mode === "play") {
    if (code === "KeyR") {
      if (!e.repeat) confirmLeave(false);
      return;
    }
    if (code === "Space" || code === "KeyE") {
      e.preventDefault();
      if (!e.repeat) chime();
      return;
    }
    if (controls.keydown(code)) e.preventDefault();
    return;
  }
  if (e.repeat) return;
  const options = Array.from(document.querySelectorAll<HTMLElement>("a,button:enabled")).filter(
    (b) => b.getClientRects().length > 0,
  );
  if (code.startsWith("Arrow")) {
    e.preventDefault();
    const index = options.indexOf(document.activeElement as HTMLElement);
    const dir = code === "ArrowLeft" || code === "ArrowUp" ? -1 : 1;
    const first = mode === "title" ? el("play") : options[0];
    (index < 0 ? first : options[(index + dir + options.length) % options.length])?.focus();
  }
  if (
    (code === "Space" || code === "Enter") &&
    !options.includes(document.activeElement as HTMLElement)
  ) {
    e.preventDefault();
    if (mode === "title") start(run.level);
    else if (mode === "pause" || mode === "restart" || mode === "exit") resume();
    else overlay.querySelector<HTMLButtonElement>(".primary,button:enabled")?.click();
  }
}
let last = 0,
  samples = 0,
  total = 0;
function frame(now: number) {
  const elapsed = (now - last) / 1000;
  last = now;
  const dt = clamp(elapsed, 0, 0.12);
  if (mode === "play") {
    let left = dt;
    while (left > 0 && !run.won) {
      const part = Math.min(left, 1 / 90);
      run.tick(part, controls.get());
      consume();
      left -= part;
    }
    updateHud(dt);
    sound.music(run.level);
  }
  if (mode === "title" || mode === "play" || mode === "won") {
    if (elapsed < 0.22 && elapsed > 0) {
      samples++;
      total += elapsed;
      if (samples >= 55) {
        if (total / samples > 0.034 && view.quality > 0.71) {
          view.quality -= 0.15;
          view.resize();
        }
        total = samples = 0;
      }
    }
    view.draw(run, dt, controls.get(), controls.hover);
  }
  requestAnimationFrame(frame);
}
function init() {
  controls.bind(canvas, view, current, chime, feedback, pause);
  el("play").onclick = () => start(run.level);
  el("choose").onclick = choose;
  el("pause").onclick = pause;
  const bell = el("chime");
  // A second thumb does not reliably generate a click while the first steers.
  bell.onpointerdown = (e) => {
    if (e.pointerType === "touch") {
      e.preventDefault();
      chime();
    }
  };
  bell.onclick = (e) => {
    if (e instanceof PointerEvent && e.pointerType === "touch") return;
    chime();
  };
  el("mute").onclick = mute;
  el("full").hidden = !document.fullscreenEnabled;
  el("full").onclick = full;
  try {
    if (localStorage.getItem("bellbound-muted") === "true") mute();
  } catch {}
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", (e) => controls.keyup(e.code, run));
  window.addEventListener("resize", () => {
    controls.clear();
    view.resize();
    if (!overlay.hidden) view.draw(run, 0, controls.get());
  });
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    last = performance.now();
  });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    pause();
  });
  canvas.addEventListener("webglcontextrestored", () => view.draw(run, 0, controls.get()));
  if (!restoreGarden()) title();
  requestAnimationFrame(frame);
}
function boot() {
  try {
    view = new View(canvas);
  } catch {
    panel(
      "pause",
      "Bellbound",
      "WebGL 2 needed",
      "Enable hardware acceleration or try another browser to play.",
    );
    action("Reload", () => location.reload(), "again", true);
    action("Arcade", () => location.assign("../"), "back");
    return;
  }
  init();
}
boot();
