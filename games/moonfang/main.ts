import { checkpoint, fits } from "../../src/checkpoint.ts";
import { Scene } from "./scene.ts";
import { wordmark } from "./mark.ts";
import { finalWave, Run, type Point, type Cue } from "./game.ts";
import { paint } from "./render.ts";
import { fighter, spirit, thorn } from "./spirits.ts";
import { sound, unlock } from "./audio.ts";
import { releaseGameAudio } from "../../src/audio-session.ts";
import { DashKeys } from "./keyboard.ts";
import { shareButton } from "../../src/share.ts";

const byId = (id: string) => document.getElementById(id)!;
const canvas = (id: string) => byId(id) as HTMLCanvasElement;
const brush = (id: string) => canvas(id).getContext("2d")!;
const world = canvas("world");
const p = world.getContext("2d", { alpha: false })!;
const show = (id: string, visible: boolean) => (byId(id).hidden = !visible);
function set(id: string, value: string) {
  const element = byId(id);
  if (element.textContent !== value) element.textContent = value;
}
function icon(id: string, symbol: string, label: string, key: string) {
  byId(id)
    .querySelector("use")!
    .setAttribute("href", "#" + symbol);
  byId(id).ariaLabel = label;
  byId(id).title = label + " (" + key + ")";
}
wordmark(brush("logo"));
fighter(brush("fox"), 32, 24, 0, 1, false);
spirit(brush("oni"), 18, 23, 0, "guard", true);
thorn(brush("oni"), 48, 23, 0);
spirit(brush("twin"), 19, 22, 0, "wisp", false);
spirit(brush("twin"), 46, 22, 0, "mage", false);

function save(key: string, value: number) {
  try {
    localStorage.setItem("moonfang-" + key, String(value));
  } catch {
    /* Storage can be disabled. */
  }
}
function read(key: string) {
  try {
    return Number(localStorage.getItem("moonfang-" + key)) || 0;
  } catch {
    return 0;
  }
}
const format = (score: number) => score.toLocaleString("en-US");
let best = read("best"),
  muted = !!read("muted");
let scene: Scene,
  run: Run | undefined,
  clock = 0;
type Panel = "guide" | "pause" | "lose" | "win";
let panel: Panel | undefined;
let resultAt = 0;
const keys = new DashKeys();
let hover: Point | undefined;
let touch = matchMedia("(pointer: coarse)").matches;
let pointer: number | undefined,
  aim: Point | undefined,
  hold = 0;

function audio(c: Cue | "go" | "click", n = 0) {
  if (!muted) sound(c, n);
}
function syncSound() {
  icon("mute", muted ? "quiet" : "loud", muted ? "Unmute" : "Mute", "M");
}
function toggleSound() {
  muted = !muted;
  syncSound();
  save("muted", Number(muted));
  if (muted) releaseGameAudio();
  else {
    unlock();
    audio("click");
  }
}
syncSound();
function fullscreen() {
  if (!document.fullscreenEnabled) return;
  const action = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  action.catch(() => {});
}
document.addEventListener("fullscreenchange", () => {
  const full = !!document.fullscreenElement;
  icon(
    "full",
    full ? "shrink" : "expand",
    full ? "Exit full screen" : "Full screen",
    "F",
  );
});
show("full", document.fullscreenEnabled);
function clearAim() {
  hover = undefined;
  aim = undefined;
  pointer = undefined;
  hold = 0;
  keys.clear();
  if (run) run.queued = undefined;
}
function resize() {
  const ratio = innerWidth / innerHeight;
  const h = run
    ? Math.max(310, Math.min(730, 310 / ratio))
    : ratio <= 1.16
      ? Math.max(424, Math.min(720, 336 / ratio))
      : 320;
  const width = Math.round(h * ratio),
    height = Math.round(h);
  if (
    scene &&
    width === world.width &&
    height === world.height &&
    !!scene.foreground === !run
  )
    return;
  world.width = width;
  world.height = height;
  p.imageSmoothingEnabled = false;
  run?.resize(width, height);
  scene = new Scene(p, !run);
  clearAim();
  if (panel) {
    scene.paint(p, clock);
    if (run) paint(p, run, clock, undefined, 0);
  }
}

function snapshot(g: Run) {
  const { sound, queued, slash, effects, ...state } = g;
  return {
    ...state,
    spawnTime: Number.isFinite(g.spawnTime) ? g.spawnTime : -1,
  };
}
const session = checkpoint("moonfang", () =>
  run && !run.outcome ? snapshot(run) : null,
);
function restoreRun() {
  const d = session.initial;
  const restored = new Run(320, 480, audio);
  if (
    !d ||
    !fits(d, snapshot(restored)) ||
    d.outcome ||
    d.w <= 0 ||
    d.h <= 91 ||
    !Number.isInteger(d.wave) ||
    d.wave < 1 ||
    d.wave > finalWave ||
    !Number.isInteger(d.group) ||
    d.group < 0 ||
    d.group > 6 ||
    !d.enemies.every(
      (e) =>
        fits(e, restored.enemies[0]) &&
        ["wisp", "mage", "lord", "guard"].includes(e.kind),
    ) ||
    !d.shots.every((q) => fits(q, { x: 0, y: 0, vx: 0, vy: 0 })) ||
    !d.thorns.every((t) => fits(t, { x: 0, y: 0 }))
  )
    return false;
  for (const k of Object.keys(snapshot(restored)))
    Object.assign(restored, { [k]: d[k as keyof typeof d] });
  if (d.spawnTime === -1) restored.spawnTime = Infinity;
  restored.effects = [];
  run = restored;
  openPanel("pause");
  resize();
  return true;
}
function syncScreen() {
  session.save();
  document.body.dataset.state = panel ? "panel" : run ? "play" : "menu";
  show("hud", !!run && !panel);
  show("overlay", !!panel);
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  clearAim();
}
function menu() {
  panel = undefined;
  run = undefined;
  set("best", "BEST   " + format(best));
  show("best", best > 0);
  syncScreen();
  resize();
}
function play() {
  if (!muted) unlock();
  panel = undefined;
  run = new Run(world.width, world.height, audio);
  syncScreen();
  resize();
  audio("go");
}
function openPanel(next: Panel) {
  if (panel) return;
  panel = next;
  syncScreen();
  const result = next === "win" || next === "lose";
  show("close", !result);
  show("rules", next === "guide");
  show("result", result);
  show("share", result);
  show("reset", next === "pause");
  show("home", next !== "guide");
  set(
    "title",
    {
      pause: "Paused",
      win: "Victory",
      lose: "Run over",
      guide: "How to play",
    }[next],
  );
  set("action", result ? "Play again" : next === "pause" ? "Resume" : "Play");
  if (result && run) {
    resultAt = performance.now();
    const record = run.score > best;
    if (record) {
      best = run.score;
      save("best", best);
    }
    set(
      "summary",
      "Wave " +
        run.wave +
        " / " +
        finalWave +
        "   ·   " +
        run.defeated +
        " defeated   ·   " +
        run.peak +
        "× chain",
    );
    set("total", format(run.score));
    const score = format(run.score);
    shareButton(
      byId("share"),
      () => `I scored ${score} in Moonfang. Can you beat my run?`,
    );
    set("record", record ? "New best!" : "Best   " + format(best));
  }
}
function closePanel() {
  if (panel === "guide") {
    menu();
    return;
  }
  if (panel === "pause") {
    panel = undefined;
    syncScreen();
    audio("click");
  }
}
function pause() {
  if (panel === "pause" || panel === "guide") closePanel();
  else if (run && !run.outcome) openPanel("pause");
}
function action() {
  if (panel === "pause") closePanel();
  else play();
}
for (const [id, fn] of Object.entries({
  mute: toggleSound,
  full: fullscreen,
  pause,
  guide: () => openPanel("guide"),
  close: closePanel,
  start: play,
  action,
  home: menu,
  reset: play,
})) {
  byId(id).addEventListener("click", () => {
    byId(id).blur();
    fn();
  });
}
window.addEventListener("resize", resize);
function suspend() {
  if (run && !panel && !run.outcome) openPanel("pause");
}
window.addEventListener("blur", suspend);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
});

function coordinates(e: PointerEvent) {
  const b = world.getBoundingClientRect();
  return {
    x: ((e.clientX - b.left) * world.width) / b.width,
    y: ((e.clientY - b.top) * world.height) / b.height,
  };
}
world.addEventListener("contextmenu", (e) => e.preventDefault());
function aimAt(event: PointerEvent) {
  return run!.pointerTarget(
    coordinates(event),
    event.pointerType === "touch" ? 18 : 9,
  );
}
world.addEventListener("pointerdown", (e) => {
  if (!run || panel || e.button !== 0 || aim || run.between || !e.isPrimary)
    return;
  touch = e.pointerType === "touch";
  hover = undefined;
  pointer = e.pointerId;
  world.setPointerCapture(pointer);
  aim = aimAt(e);
  hold = 0;
});
world.addEventListener("pointermove", (e) => {
  if (!run || panel || run.between) return;
  if (pointer === e.pointerId) aim = aimAt(e);
  else if (!aim && e.pointerType === "mouse") hover = coordinates(e);
});
world.addEventListener("pointerleave", () => {
  hover = undefined;
});
world.addEventListener("pointerup", (e) => {
  if (pointer !== e.pointerId) return;
  if (!panel) run?.dash(aimAt(e));
  pointer = undefined;
  aim = undefined;
  hold = 0;
});
function cancelPointer(e: PointerEvent) {
  if (pointer === e.pointerId) clearAim();
}
world.addEventListener("lostpointercapture", cancelPointer);
world.addEventListener("pointercancel", cancelPointer);
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const key = e.code;
  if (key === "KeyM" && !e.repeat) toggleSound();
  if (key === "KeyF" && !e.repeat) fullscreen();
  if (key === "KeyP" || key === "Escape") {
    if (!e.repeat) pause();
    return;
  }
  if (key === "KeyR" && run && !e.repeat) {
    play();
    return;
  }
  if (key === "Space" || key === "Enter") {
    if (e.target instanceof HTMLElement && e.target.matches("a,button")) return;
    e.preventDefault();
    if (e.repeat) return;
    if (run?.outcome && performance.now() - resultAt < 450) return;
    if (!run || panel) {
      action();
      return;
    }
    if (key === "Enter") return;
  }
  if (keys.accepts(key) && run && !panel) {
    e.preventDefault();
    if (e.repeat || run.between || pointer !== undefined) return;
    touch = false;
    hover = undefined;
    if (!keys.aim) hold = 0;
    const direction = keys.press(key);
    aim = run.direction(direction.x, direction.y);
  }
});
window.addEventListener("keyup", (e) => {
  const shot = keys.release(e.code);
  if (shot && run && !panel) {
    run.dash(run.direction(shot.x, shot.y));
    aim = undefined;
    hold = 0;
  }
});

const tips = [
  "Hold to aim  ·  Release to dash through spirits",
  "Avoid spinning thorns  ·  Slice through fireballs",
  "Gold armor takes two hits",
  "Cut three in one dash to heal",
  "Clear the spirits, then strike the Oni Lord",
];
function hud(g: Run) {
  set("score", String(g.score).padStart(6, "0"));
  set(
    "wave",
    g.wave === finalWave ? "ONI LORD" : "WAVE  " + g.wave + " / " + finalWave,
  );
  set("chain", g.combo > 1 && g.chainTime > 0 ? g.combo + "× CHAIN" : "");
  byId("meter").style.width = g.progress * 100 + "%";
  Array.from(byId("lives").children).forEach((el, j) =>
    el.classList.toggle("lost", j >= g.hearts),
  );
  byId("lives").ariaLabel = g.hearts === 1 ? "1 heart" : g.hearts + " hearts";
  const tip = g.intro
    ? touch
      ? tips[0]
      : "WASD / arrows to dash  ·  Space to target  ·  Click to strike"
    : g.wave > 1 && g.sinceWave < 5.5
      ? tips[g.wave - 1]
      : "";
  show("tip", !!tip && !g.between);
  set("tip", tip);
  show("banner", !!g.between);
  set("banner", "Wave " + g.wave + " clear");
}
let last = 0;
function frame(ms: number) {
  const dt = Math.min(0.06, (ms - last) / 1000);
  last = ms;
  if (!panel) {
    if (aim) {
      hold += dt;
      if (keys.aim && run) aim = run.direction(keys.aim.x, keys.aim.y);
    }
    const delta = aim && hold < 1.2 ? dt * 0.23 : dt;
    clock += delta;
    scene.paint(p, clock);
    if (run) {
      for (let elapsed = 0; elapsed < delta; elapsed += 1 / 120)
        run.step(Math.min(1 / 120, delta - elapsed));
      const preview =
        hover && !run.between ? run.pointerTarget(hover, 9) : undefined;
      paint(p, run, clock, aim ?? preview ?? run.queued, hold, !!aim);
      hud(run);
      if (run.outcome) openPanel(run.outcome);
    }
  }
  requestAnimationFrame(frame);
}
if (!restoreRun()) menu();
requestAnimationFrame(frame);
