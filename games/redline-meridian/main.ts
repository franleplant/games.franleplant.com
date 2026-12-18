import { checkpoint } from "../../src/checkpoint.ts";
import { createGraphics } from "../../src/graphics.ts";
import { Mixer } from "./audio.ts";
import { Hud } from "./hud.ts";
import { View } from "./view.ts";
import {
  clamp,
  coalition,
  decide,
  depart,
  fresh,
  idle,
  recover,
  Road,
  upgrade,
  valid,
  type Save,
} from "./road.ts";
import * as ui from "./ui.ts";

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const screen = get("ui"),
  canvas = get<HTMLCanvasElement>("hud"),
  touch = get("drive"),
  radio = get("radio"),
  coach = get("coach"),
  sound = get("sound");
const key = "redline-meridian-v1";
let available = true;
function load(suffix: string) {
  try {
    return JSON.parse(localStorage.getItem(key + suffix) ?? "null");
  } catch {
    return null;
  }
}
function store(suffix: string, value: unknown) {
  try {
    localStorage.setItem(key + suffix, JSON.stringify(value));
  } catch {
    available = false;
  }
}
const raw = load(""),
  mix = new Mixer(),
  hud = new Hud(canvas);
const view = createGraphics(() => new View(get("world")));
mix.muted = load(".mute") === true;
let hasSave = valid(raw),
  save: Save = hasSave ? raw : fresh(),
  r = new Road(save);
let parked: Road | undefined;
type Mode =
  | "front"
  | "new"
  | "scene"
  | "choice"
  | "garage"
  | "play"
  | "clear"
  | "pause"
  | "loss"
  | "manual"
  | "journal"
  | "end";
let mode: Mode = "front",
  back: Mode = "front",
  line = 0,
  age = 0,
  previous = performance.now(),
  acc = 0;
let mobile = matchMedia("(pointer:coarse)").matches,
  auto = load(".auto") ?? (mobile || save.story);
const keys = new Set<string>(),
  press = new Set<string>(),
  contacts = new Map<number, string>();
let stick:
  | { id: number; x: number; y: number; dx: number; dy: number }
  | undefined;
let subtitle = "";
function write() {
  hasSave = true;
  store("", save);
}
function release() {
  stick = undefined;
  keys.clear();
  press.clear();
  contacts.clear();
  for (const b of touch.querySelectorAll("button")) b.classList.remove("on");
}
function soundLabel() {
  sound.textContent = mix.muted ? "Sound off" : "Sound on";
}
function mute() {
  mix.muted = !mix.muted;
  store(".mute", mix.muted);
  if (mix.muted) mix.off();
  else mix.on();
  soundLabel();
}
function set(next: Mode, html = "") {
  release();
  mode = next;
  age = acc = 0;
  screen.innerHTML = html;
  const driving = next === "play";
  document.body.className = next;
  subtitle = "";
  radio.hidden = coach.hidden = true;
  canvas.hidden = !driving;
  touch.hidden = !driving || !mobile;
  get("pause").hidden = !driving;
  get("fire").textContent = auto ? "Auto on" : "Auto off";
  if (next === "pause" || next === "manual" || next === "journal") mix.off();
}
function home() {
  set("front", ui.front(hasSave ? save : undefined));
}
function launch() {
  parked = undefined;
  save.phase = "drive";
  write();
  r = new Road(save);
  hud.clear();
  set("play");
  mix.fx("boost");
}
function scene() {
  set("scene", ui.scene(save, line));
  mix.fx("radio");
}
function onward() {
  if (save.phase === "drive") launch();
  else if (save.phase === "garage") set("garage", ui.garage(save));
  else {
    line = 0;
    scene();
  }
}
function finishScene() {
  if (save.phase === "intro") launch();
  else if (save.phase === "choice") set("choice", ui.choice(save));
  else set("end", ui.ending(save));
}
function stopped(lost = false) {
  set(lost ? "loss" : "pause", ui.stopped(r, lost, available, auto));
}
function toggleAuto() {
  auto = !auto;
  store(".auto", auto);
  get("fire").textContent = auto ? "Auto on" : "Auto off";
  if (mode === "play") r.message(auto ? "Auto-fire on" : "Auto-fire off");
  if (mode === "pause" || mode === "loss") stopped(mode === "loss");
}
function act(id: string) {
  mix.on();
  mix.fx("select");
  switch (id) {
    case "home":
      if (mode === "pause") parked = r;
      home();
      break;
    case "new":
      set("new", ui.modes(hasSave));
      break;
    case "manual":
      back = mode;
      set("manual", ui.guide(mobile));
      break;
    case "journal":
      back = mode;
      set("journal", ui.journal(save));
      break;
    case "back":
      if (back === "pause" || back === "loss") stopped(back === "loss");
      else if (back === "garage") onward();
      else if (back === "end") finishScene();
      else home();
      break;
    case "driver":
    case "story":
      parked = undefined;
      save = fresh(id === "story");
      auto = save.story || mobile;
      store(".auto", auto);
      write();
      onward();
      break;
    case "continue":
      if (parked) {
        r = parked;
        parked = undefined;
        view.draw(r, idle(), 0);
        set("play");
      } else onward();
      break;
    case "replay":
      onward();
      break;
    case "next":
      if (++line < ui.conversation(save).length) scene();
      else finishScene();
      break;
    case "skip":
      finishScene();
      break;
    case "go":
      depart(save);
      write();
      onward();
      break;
    case "auto":
      toggleAuto();
      break;
    case "resume":
      set("play");
      break;
    case "restart":
      launch();
      break;
    case "ease":
      save.story = auto = true;
      store(".auto", true);
      launch();
      break;
    case "pick0":
    case "pick1":
    case "pick2":
      if (id === "pick2") coalition(save);
      else decide(save, Number(id.slice(-1)));
      write();
      onward();
      break;
    case "mod0":
    case "mod1":
    case "mod2":
    case "mod3": {
      const scroll = screen.querySelector(".scroll")!.scrollTop;
      upgrade(save, Number(id.slice(-1)));
      write();
      onward();
      screen.querySelector(".scroll")!.scrollTop = scroll;
      break;
    }
  }
  bookmark.save();
}
screen.addEventListener("click", (e) => {
  const action = (e.target as HTMLElement).closest("button")?.dataset.act;
  if (action) act(action);
});
get("pause").onclick = () => {
  if (mode === "play") stopped();
};
sound.onclick = () => {
  mute();
  sound.blur();
};
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.code;
  if (k === "KeyM") {
    if (!e.repeat) mute();
    return;
  }
  if (k === "KeyP" || k === "Escape") {
    e.preventDefault();
    if (e.repeat) return;
    if (mode === "play") stopped();
    else if (mode === "pause") act("resume");
    else if (["manual", "journal"].includes(mode)) act("back");
    else if (mode === "new") home();
    else if (mode === "scene" && k === "Escape") act("skip");
    return;
  }
  if (mode !== "play") {
    if (e.repeat) return;
    if (
      (k === "Space" || k === "Enter") &&
      !(
        e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLAnchorElement
      )
    ) {
      e.preventDefault();
      screen.querySelector<HTMLButtonElement>(".hot")?.click();
    }
    if (/^Digit[123]$/.test(k))
      screen
        .querySelectorAll<HTMLButtonElement>(".choices button")
        [Number(k.at(-1)) - 1]?.click();
    return;
  }
  if (k === "Tab" || k === "Space" || k.startsWith("Arrow")) e.preventDefault();
  if (k === "KeyF") {
    if (!e.repeat) toggleAuto();
    return;
  }
  mix.on();
  keys.add(k);
  if (!e.repeat) press.add(k);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("contextmenu", (e) => {
  if (mode === "play") e.preventDefault();
});
canvas.onpointerdown = (e) => {
  if (mode !== "play") return;
  mix.on();
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (e.pointerType === "touch" && !mobile) {
    mobile = true;
    touch.hidden = false;
    auto = true;
    get("fire").textContent = "Auto on";
  }
  if (stick) return;
  canvas.setPointerCapture(e.pointerId);
  stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
};
window.addEventListener("mousedown", (e) => {
  if (mode !== "play" || e.target !== canvas) return;
  if (e.button === 2) {
    e.preventDefault();
    keys.add("MouseRight");
  }
  if (e.button === 1) {
    e.preventDefault();
    press.add("KeyE");
  }
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 2) keys.delete("MouseRight");
});
window.addEventListener("pointermove", (e) => {
  if (stick?.id === e.pointerId) {
    stick.dx = clamp((e.clientX - stick.x) / 49, -1, 1);
    stick.dy = clamp((stick.y - e.clientY) / 62, -1, 1);
  }
});
touch.onpointerdown = (e) => {
  const b = e.target as HTMLElement,
    code = b.dataset.code;
  if (!code || mode !== "play") return;
  e.preventDefault();
  mix.on();
  if (code === "KeyF") {
    toggleAuto();
    return;
  }
  b.setPointerCapture(e.pointerId);
  contacts.set(e.pointerId, code);
  keys.add(code);
  press.add(code);
  b.classList.add("on");
};
function lift(e: PointerEvent) {
  if (e.pointerId === stick?.id) stick = undefined;
  const k = contacts.get(e.pointerId);
  if (!k) return;
  contacts.delete(e.pointerId);
  keys.delete(k);
  touch.querySelector('[data-code="' + k + '"]')?.classList.remove("on");
}
window.addEventListener("pointerup", lift);
window.addEventListener("pointercancel", lift);
function interrupt() {
  if (mode === "play") stopped();
  mix.off();
  release();
}
window.addEventListener("blur", interrupt);
window.addEventListener("pagehide", interrupt);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) interrupt();
});
window.addEventListener("resize", () => {
  view.resize();
  hud.resize();
});
function controls() {
  const held = (...codes: string[]) =>
    codes.some((k) => keys.has(k) || press.has(k));
  return {
    turn:
      stick?.dx ??
      Number(held("KeyD", "ArrowRight")) - Number(held("KeyA", "ArrowLeft")),
    throttle: (stick?.dy ?? 0) > 0.42 || held("KeyW", "ArrowUp"),
    brake: (stick?.dy ?? 0) < -0.42 || held("KeyS", "ArrowDown"),
    fire: !!stick || auto || held("Space"),
    boost: held("ShiftLeft", "ShiftRight", "MouseRight"),
    pulse: press.has("KeyE"),
  };
}
function captions() {
  const s = r.s,
    index = save.index;
  const lesson =
    index === 0
      ? s < 260
        ? mobile
          ? "Drag to steer through gold"
          : "A  D   /   Steer through gold"
        : s < 530
          ? auto
            ? "Line up behind red cars"
            : mobile
              ? "Hold to fire"
              : "SPACE   /   Hold to fire"
          : s < 760
            ? mobile
              ? "Tap Boost to smash barriers"
              : "SHIFT   /   Boost through barriers"
            : s < 1030
              ? mobile
                ? "Pulse when charged"
                : "E   /   Pulse when charged"
              : ""
      : index === 1 && s < 280
        ? "Line up behind each hunter"
        : index === 2 && s < 270
          ? "Dodge red firing lanes"
          : r.leg.job === "race" && s < 320
            ? mobile
              ? "Drag up and hold Boost"
              : "W + SHIFT   /   Sprint to the finish"
            : r.leg.job === "link" && s < 170
              ? "Drive through cyan gates"
              : "";
  if (coach.textContent !== lesson) coach.textContent = lesson;
  coach.hidden = !lesson;
  radio.hidden = r.lineAge <= 0;
  if (!radio.hidden && subtitle !== r.line) {
    radio.innerHTML = ui.comms(r.speaker, r.line);
    subtitle = r.line;
  }
}
const step = 1 / 90;
function tick(now: number) {
  const dt = clamp((now - previous) / 1000, 0, 0.091);
  previous = now;
  if (!document.hidden) {
    age += dt;
    if (mode === "play") {
      acc += dt;
      const i = controls();
      while (acc >= step && r.result === "live") {
        acc -= step;
        r.step(step, i);
        i.pulse = false;
        press.clear();
        for (const e of r.events) {
          mix.fx(e.action);
          hud.effect(e, r);
        }
      }
      view.draw(r, i, dt);
      hud.draw(r, view, dt, mobile, auto);
      captions();
      if (r.result === "lost") {
        stopped(true);
        mix.fx("loss");
      } else if (r.result === "won") {
        r.settle();
        write();
        set(
          "clear",
          '<div class="clearance"><div class="kicker">Leg complete</div><h2>' +
            r.leg.name +
            "</h2></div>",
        );
        mix.fx("win");
        bookmark.save();
      }
    } else if (mode === "clear") {
      r.s += dt * r.speed * 0.39;
      r.t += dt * 0.39;
      view.draw(r, idle(), dt * 0.39, Math.min(1, age * 0.64));
      if (age > 1.65) onward();
    }
    mix.tick(mode === "play" ? r : undefined);
  }
  requestAnimationFrame(tick);
}
const bookmark = checkpoint("redline-meridian", () => {
  if (parked)
    return { save, mode: "front" as const, line, road: parked.snapshot() };
  if (
    !hasSave ||
    mode === "front" ||
    mode === "new" ||
    mode === "end" ||
    (mode === "manual" && back === "front")
  )
    return null;
  const active =
    ["play", "pause"].includes(mode) ||
    (["manual", "journal"].includes(mode) && back === "pause");
  return { save, mode, line, road: active ? r.snapshot() : undefined };
});
function init() {
  soundLabel();
  const old = bookmark.initial;
  if (!old || !hasSave || JSON.stringify(old.save) !== JSON.stringify(save)) {
    home();
    return;
  }
  if (save.phase === "drive") {
    if (old.mode === "front") {
      parked = old.road && recover(old.road, save);
      home();
      return;
    }
    r = (old.road && recover(old.road, save)) || new Road(save);
    view.draw(r, idle(), 0);
    stopped();
    return;
  }
  if (old.mode === "choice" && save.phase === "choice") {
    finishScene();
    return;
  }
  if (
    old.mode === "scene" &&
    Number.isInteger(old.line) &&
    old.line >= 0 &&
    old.line < ui.conversation(save).length
  ) {
    line = old.line;
    scene();
    return;
  }
  onward();
}
init();
requestAnimationFrame(tick);
