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
  tunes,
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
let convoy: Road | undefined;
let advance: number | undefined;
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
let pad: Gamepad | undefined;
let lastButtons: boolean[] = [];
let controller = false;
function pollController() {
  // Standard mapping keeps the triggers available for gas and handbrake
  // while the driver's thumbs steer and work the weapons.
  try {
    pad =
      Array.from(navigator.getGamepads?.() ?? []).find(
        (p) => p?.mapping === "standard",
      ) ?? undefined;
  } catch {
    pad = undefined;
  }
  if (!pad) {
    if (controller && mode === "play") stopped();
    lastButtons = [];
    controller = false;
    return;
  }
  const buttons = pad.buttons.map((b) => b.pressed);
  const pushed = (k: number) => buttons[k] && !lastButtons[k];
  if (buttons.some(Boolean)) controller = true;
  if (pushed(9) && mode === "play") stopped();
  else if (pushed(9) && mode === "pause") act("resume");
  else if (mode === "play") {
    if (pushed(3)) press.add("KeyE");
    if (pushed(4)) toggleAuto();
  } else if (mode !== "clear" && controller) {
    const options = Array.from(
      screen.querySelectorAll<HTMLButtonElement>("button:enabled"),
    );
    const focus =
      options.find((b) => b === document.activeElement) ??
      options.find((b) => b.classList.contains("hot")) ??
      options[0];
    if (focus) {
      const direction =
        Number(pushed(13) || pushed(15)) - Number(pushed(12) || pushed(14));
      const current = options.indexOf(focus);
      const selected =
        options[(current + direction + options.length) % options.length];
      if (direction || document.activeElement !== selected) selected.focus();
      if (pushed(0)) selected.click();
      else if (pushed(1)) {
        if (mode === "scene") act("skip");
        else if (mode === "manual" || mode === "journal") act("back");
        else if (mode === "new") home();
        else if (mode === "pause") act("resume");
      }
    }
  }
  lastButtons = buttons;
}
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
  if (mix.muted) {
    clearTimeout(advance);
    mix.off();
  } else {
    mix.on();
    if (mode === "scene") narrate();
  }
  soundLabel();
}
function set(next: Mode, html = "") {
  clearTimeout(advance);
  if (next !== "scene") convoy = undefined;
  mix.silence();
  release();
  mode = next;
  age = acc = 0;
  screen.innerHTML = html;
  const driving = next === "play";
  document.body.className = next;
  document.body.classList.toggle("sweep", next === "play" && r.t < 1.7);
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
  if (
    !convoy &&
    save.phase === "intro" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    // The convoy has its own clock. Never run the mission's combat, timer
    // or pickups while the player is listening to a chapter introduction.
    convoy = new Road(save);
    convoy.s = 64;
    convoy.speed = 28;
    convoy.x = -3;
  }
  set("scene", ui.scene(save, line, !!convoy));
  mix.fx("radio");
  narrate();
}
function narrate() {
  const lines = ui.conversation(save);
  mix.speak(lines[line][1], () => {
    // Leave Drive, Choose and Finish to the player.
    if (line + 1 === lines.length) return;
    advance = window.setTimeout(() => {
      line++;
      scene();
      bookmark.save();
    }, 380);
  });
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
    case "tune0":
    case "tune1":
    case "tune2":
    case "mod0":
    case "mod1":
    case "mod2":
    case "mod3": {
      const scroll = screen.querySelector(".scroll")!.scrollTop;
      const index = Number(id.slice(-1));
      if (id.startsWith("tune") && index < tunes.length) save.tune = index;
      else upgrade(save, index);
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
  controller = false;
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
  controller = false;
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
  clearTimeout(advance);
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
  const down = (n: number) => !!(controller && pad?.buttons[n]?.pressed);
  const axis = controller ? (pad?.axes[0] ?? 0) : 0;
  const move = Math.sign(axis) * clamp((Math.abs(axis) - 0.125) / 0.875, 0, 1);
  return {
    turn:
      Number(held("KeyD", "ArrowRight")) - Number(held("KeyA", "ArrowLeft")) ||
      move ||
      stick?.dx ||
      0,
    throttle: !!stick || held("KeyW", "ArrowUp") || down(7),
    brake: (stick?.dy ?? 0) < -0.42 || held("KeyS", "ArrowDown") || down(6),
    fire: !!stick || auto || held("Space") || down(2),
    boost: held("ShiftLeft", "ShiftRight", "MouseRight") || down(0),
    pulse: press.has("KeyE"),
  };
}
function captions() {
  const s = r.s;
  const gas = controller
    ? "Hold RT to drive"
    : mobile
      ? "Hold and drag to drive"
      : "Hold W or ↑ to drive";
  const boost = controller ? "A" : mobile ? "Boost" : "Shift";
  const pulse = controller ? "Y" : mobile ? "Pulse" : "E";
  const fire = controller ? "X" : mobile ? "Drag" : "Space";
  function tip() {
    if (!r.engaged || r.speed < 3) return gas;
    if (r.counter) return pulse + "   /   Counter now";
    if (save.index === 0) {
      if (s < 142)
        return auto
          ? "Line up behind a raider"
          : fire + "   /   Fire from the slipstream";
      if (s < 248) return "Left ramp or " + boost + " through the wall";
      if (s < 386) return boost + "   /   Ram instead of firing";
      if (s < 528) return "Tail a raider to charge Deadeye";
      if (s < 690) return pulse + "   /   Counter just before a hit";
      if (s < 920)
        return controller
          ? "LT + turn, then release to drift"
          : mobile
            ? "Pull down in a turn to drift"
            : "S + turn   /   Release for drift turbo";
    }
    if (save.index === 1 && s < 280) return "Tail the hunters to pierce armor";
    if (save.index === 2 && s < 270) return "He brakes after firing. Ram him.";
    if (r.leg.job === "race" && s < 320)
      return boost + "   /   Sprint to the finish";
    if (r.leg.job === "link" && s < 170) return "Drive through cyan gates";
    return "";
  }
  const lesson = tip();
  coach.classList.toggle("urgent", r.counter);
  coach.classList.toggle("ignition", !r.engaged);
  if (coach.textContent !== lesson) coach.textContent = lesson;
  coach.hidden = !lesson;
  radio.hidden = r.lineAge <= 0;
  if (!radio.hidden && subtitle !== r.line) {
    radio.innerHTML = ui.comms(r.speaker, r.line);
    subtitle = r.line;
  }
  if (mobile) {
    const b = get("pulse");
    b.classList.toggle("urgent", r.counter);
    b.textContent = r.counter ? "Counter" : "Pulse";
  }
}
const step = 1 / 90;
function tick(now: number) {
  const dt = clamp((now - previous) / 1000, 0, 0.091);
  previous = now;
  if (!document.hidden) {
    pollController();
    age += dt;
    if (mode === "play" || convoy) view.adapt(dt);
    if (mode === "play") {
      const i = controls();
      const waiting = r.t >= 1.95 && !r.engaged && !i.throttle && !i.boost;
      const delta = waiting ? 0 : dt * (r.focusTime > 0 ? 0.36 : 1);
      acc += delta;
      while (acc >= step && r.result === "live") {
        acc -= step;
        r.step(step, r.t < 1.7 ? idle() : i);
        i.pulse = false;
        press.clear();
        for (const e of r.events) {
          mix.fx(e.action);
          if (e.action === "radio") mix.speak(r.line);
          hud.effect(e, r);
          if (e.wreck) view.crash(e.wreck, e, r);
        }
      }
      view.draw(r, i, delta);
      if (r.t >= 1.7) {
        document.body.classList.remove("sweep");
        hud.draw(r, view, delta, mobile, auto);
        captions();
      }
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
    } else if (mode === "scene" && convoy) {
      convoy.s += dt * convoy.speed;
      convoy.t += dt;
      view.draw(convoy, idle(), dt, 0, line);
    } else if (mode === "clear") {
      r.s += dt * r.speed * 0.39;
      r.t += dt * 0.39;
      view.draw(r, idle(), dt * 0.39, Math.min(1, age * 0.64));
      if (age > 1.65) onward();
    }
    mix.tick(mode === "play" ? r : convoy);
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
