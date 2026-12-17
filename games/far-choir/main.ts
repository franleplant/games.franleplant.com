import { checkpoint as bookmark, indexIn } from "../../src/checkpoint.ts";
import { Flight, clamp, neutral, fresh, restore, type Input } from "./sim.ts";
import { flightState, recoverFlight } from "./flight-save.ts";
import { chapters, ending, type Line, cast } from "./story.ts";
import {
  button,
  chapter,
  count,
  kit,
  loadout,
  manual,
  panel,
  scene,
  title,
} from "./ui.ts";
import { HUD, choose } from "./hud.ts";
import { View } from "./view.ts";
import { Score } from "./sound.ts";

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const canvas = $<HTMLCanvasElement>("#view"),
  overlay = $<HTMLCanvasElement>("#hud"),
  ui = $("#ui"),
  sound = $("#sound"),
  touch = $("#touch");
const key = "far-choir-flight-1";
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
let unavailable = false;
function write(k: string, s: string) {
  try {
    localStorage.setItem(k, s);
  } catch {
    unavailable = true;
  }
}
const score = new Score();
let checkpoint = restore(read(key)),
  muted = read(key + "-mute") === "1",
  assist = Number(read(key + "-aim")) || 1;
let mobile = matchMedia("(pointer:coarse)").matches;
const hud = new HUD(overlay);
function create() {
  try {
    return new View(canvas);
  } catch (e) {
    ui.innerHTML = panel(
      "Display error",
      "WebGL 2 unavailable",
      "<p>Enable hardware acceleration in a WebGL 2 browser, then reload this page.</p>",
    );
    throw e;
  }
}
const view = create();
let f = new Flight(fresh());
type Mode =
  | "home"
  | "play"
  | "pause"
  | "help"
  | "log"
  | "scene"
  | "kit"
  | "choice"
  | "dead"
  | "ending"
  | "new"
  | "clear";
let mode: Mode = "home",
  fromPause = false,
  lines: Line[] = [],
  sceneIndex = 0,
  passage: "intro" | "out" | "end" = "intro",
  age = 0,
  elapsed = 0,
  flash = 0;
let pressed = new Set<string>(),
  lmb = false,
  rmb = false,
  keys = new Set<string>();
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
const fingers = new Map<number, string>();
let stick:
  | { id: number; x: number; y: number; dx: number; dy: number }
  | undefined;
let pointer: number | undefined;
const row = (...actions: string[]) =>
  `<div class="row">${actions.join("")}</div>`;
const act = (id: string, label: string, primary = false) =>
  button(id, label, primary);
const cancel = act("back", "Back");
function release() {
  pressed.clear();
  keys.clear();
  fingers.clear();
  lmb = rmb = false;
  stick = undefined;
  pointer = undefined;
  for (const b of touch.querySelectorAll("button")) b.classList.remove("on");
}
function setMode(next: Mode, html = "") {
  release();
  mode = next;
  age = 0;
  ui.innerHTML = html;
  const playing = mode === "play";
  document.body.className = playing
    ? "playing"
    : ["scene", "clear"].includes(mode)
      ? "film"
      : "";
  overlay.hidden = !playing;
  touch.hidden = !playing || !mobile;
  $("#pause").hidden = !playing;
  if (["pause", "log", "help", "dead"].includes(next)) score.release();
}
function save() {
  checkpoint = structuredClone(f.save);
  write(key, JSON.stringify(checkpoint));
}
function audio() {
  if (!muted && !["pause", "log", "help", "dead"].includes(mode))
    score.unlock();
}
function toggle() {
  muted = !muted;
  write(key + "-mute", muted ? "1" : "0");
  if (muted) score.release();
  else audio();
  sound.textContent = muted ? "Sound off" : "Sound on";
}
function home() {
  view.clear();
  f = new Flight(fresh());
  setMode("home", title(checkpoint));
}
function help(pause: boolean) {
  fromPause = pause;
  setMode(
    "help",
    panel(
      "Pilot reference",
      "Flight manual",
      manual(mobile) + row(act("back", "Back", true)),
      true,
    ),
  );
}
function pause() {
  f.painting = false;
  f.locks = [];
  setMode(
    "pause",
    panel(
      chapter(f.save),
      f.leg.name,
      `<p>${f.order}</p><p>${f.easy ? "Story" : "Pilot"} &nbsp; / &nbsp; ${unavailable ? "Storage unavailable. This checkpoint lasts until you reload." : "Refresh resumes here. Retry returns to the encounter start."}</p>
 ${row(button("resume", "Resume", true, "P"), act("manual", "Controls"), act("log", "Crew & log"))}
 <label>Aim assist radius <output>${Math.round(assist * 100)}%</output><input id="aim" type="range" min=".4" max="2" step=".1" value="${assist}"></label>
 ${row(act("retry", "Restart encounter"), act("home", "Title screen"))}`,
    ),
  );
}
function log() {
  const lines = [...chapters[f.c].scene, ...f.history]
    .map(([who, txt]) => `<p><b>${cast[who][0]}</b> &nbsp; ${txt}</p>`)
    .join("");
  setMode(
    "log",
    panel(
      "Ship manifest",
      "Needle & crew",
      loadout(f.save) +
        row(act("back", "Back to pause", true)) +
        "<h3>Radio log</h3>" +
        lines +
        row(act("back", "Back")),
      true,
    ),
  );
}
function cinema(which: typeof passage) {
  view.clear();
  passage = which;
  const chapter = chapters[f.c];
  lines =
    which === "out"
      ? chapter.out
      : which === "intro"
        ? chapter.scene
        : ending(f.save.done === "sun", f.save.crew.length);
  sceneIndex = 0;
  frame();
}
function frame() {
  setMode(
    "scene",
    scene(f, lines[sceneIndex], sceneIndex, lines.length, passage === "end"),
  );
  score.effect("radio");
}
function proceed() {
  if (passage === "intro") {
    launch();
    return;
  }
  if (passage === "end") {
    summary();
    return;
  }
  if (f.c === 5) {
    setMode(
      "choice",
      panel(
        "Bell Nine  /  Awaiting orders",
        "Where is home?",
        `
 <p>Your choice decides the fate of the city and the Choir.</p><div class="choices">
 ${button("sun", "<b>Light the sun</b><span>Give the city a dawn. Leave Fin as keeper.</span>", false, "1")}
 ${button("void", "<b>Take the city</b><span>Keep Fin aboard. Tow everyone into deep space.</span>", false, "2")}
 </div>`,
      ),
    );
  } else setMode("kit", kit(f));
}
function launch() {
  view.clear();
  f = new Flight(f.save);
  setMode("play");
  flash = 0.74;
  score.effect("boost");
  mouse.x = innerWidth / 2;
  mouse.y = innerHeight / 2;
}
function advance() {
  const last = f.save.leg === chapters[f.c].legs.length - 1;
  if (last) {
    f.save.intermission = true;
    save();
    cinema("out");
  } else {
    f.save.leg++;
    save();
    launch();
  }
}
function resume() {
  if (!checkpoint) return;
  f = new Flight(checkpoint);
  view.clear();
  if (f.save.done) {
    cinema("end");
    return;
  }
  if (f.save.intermission) {
    cinema("out");
    return;
  }
  if (!f.save.leg) cinema("intro");
  else launch();
}
function summary() {
  setMode(
    "ending",
    panel(
      "Far Choir  /  Campaign complete",
      f.save.done === "sun" ? "Lightkeeper" : "Deep water",
      `
 <p>Six chapters &nbsp; · &nbsp; ${f.easy ? "Story" : "Pilot"} &nbsp; · &nbsp; ${f.save.crew.length} of 6 rescued</p>
 <p>${f.save.kills} kills &nbsp; · &nbsp; ${f.save.deflect} reflections &nbsp; · &nbsp; ${f.save.rings} gates</p>
 ${loadout(f.save)}
 ${row(act("home", "Title screen", true), act("replay", "Replay ending"))}
 `,
    ),
  );
}
function action(id: string) {
  switch (id) {
    case "new":
      setMode(
        "new",
        panel(
          "Story campaign",
          "Choose a flight",
          `
 <p>${checkpoint ? "Starting a new flight replaces your saved campaign. " : ""}Each encounter starts with a repaired hull. Retry as often as you need.</p>
 <div class="choices">${button("pilot", "<b>Pilot</b><span>Standard combat. Dodge, aim and manage heat.</span>", false, "1")}
 ${button("story", "<b>Story</b><span>Extra armor, stronger guns and longer escape windows.</span>", false, "2")}</div>
 ${row(cancel)}`,
        ),
      );
      break;
    case "pilot":
    case "story":
      f = new Flight(fresh(id === "story"));
      save();
      cinema("intro");
      break;
    case "continue":
    case "replay":
      resume();
      break;
    case "next":
      if (++sceneIndex >= lines.length) proceed();
      else frame();
      break;
    case "skip":
      proceed();
      break;
    case "mod0":
    case "mod1":
      f.save.mods.push(+id.at(-1)!);
      f.save.chapter++;
      f.save.leg = 0;
      f.save.intermission = false;
      save();
      cinema("intro");
      break;
    case "sun":
    case "void":
      f.save.done = id;
      save();
      cinema("end");
      break;
    case "resume":
      setMode("play");
      break;
    case "retry":
      f = new Flight(checkpoint!);
      launch();
      break;
    case "ease":
      f = new Flight(checkpoint!);
      f.save.story = true;
      save();
      launch();
      break;
    case "home":
      home();
      break;
    case "guide":
      help(false);
      break;
    case "manual":
      help(true);
      break;
    case "log":
      log();
      break;
    case "back":
      if (mode === "log" || (mode === "help" && fromPause)) pause();
      else home();
      break;
  }
  audio();
  score.effect("ui");
}
function lost() {
  setMode(
    "dead",
    panel(
      chapter(f.save),
      !f.ark
        ? "Convoy lost"
        : f.reason.includes("wave")
          ? "Overtaken"
          : "Hull breached",
      `<p>${f.reason}</p><p>Your progress up to the start of this encounter is safe.</p>
 ${row(button("retry", "Retry encounter", true, "↵"), f.easy ? "" : act("ease", "Switch to Story"), act("home", "Title screen"))}`,
    ),
  );
  if (!muted) {
    score.unlock();
    score.effect("lost");
    window.setTimeout(() => {
      if (mode === "dead") score.release();
    }, 2000);
  }
}
ui.addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest("button")?.dataset.act;
  if (id) action(id);
});
ui.addEventListener("input", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.id === "aim") {
    assist = +input.value;
    $("output").textContent = Math.round(assist * 100) + "%";
    write(key + "-aim", input.value);
  }
});
sound.textContent = muted ? "Sound off" : "Sound on";
sound.onclick = () => {
  toggle();
  sound.blur();
};
$("#pause").onclick = pause;
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  const k = e.code;
  if (k === "KeyM") {
    if (!e.repeat) toggle();
    return;
  }
  if (k === "Escape" || k === "KeyP") {
    e.preventDefault();
    if (e.repeat) return;
    if (mode === "play") pause();
    else if (mode === "pause") action("resume");
    else if (mode === "help" || mode === "log" || mode === "new")
      action("back");
    else if (mode === "scene" && k === "Escape") action("skip");
    return;
  }
  if (mode !== "play") {
    if (e.repeat || e.target instanceof HTMLInputElement) return;
    if (
      (k === "Enter" || k === "Space") &&
      !(
        e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLAnchorElement
      )
    ) {
      e.preventDefault();
      const b = ui.querySelector<HTMLButtonElement>(".primary");
      if (b) b.click();
    }
    if (k === "Digit1" || k === "Digit2")
      ui.querySelectorAll<HTMLButtonElement>(".choices button")[
        Number(k.at(-1)) - 1
      ]?.click();
    return;
  }
  if (
    [
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
      "Tab",
    ].includes(k)
  )
    e.preventDefault();
  audio();
  keys.add(k);
  if (!e.repeat) pressed.add(k);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("contextmenu", (e) => {
  if (mode === "play") e.preventDefault();
});
function point(e: PointerEvent) {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
}
overlay.addEventListener("pointerdown", (e) => {
  if (mode !== "play") return;
  e.preventDefault();
  audio();
  overlay.setPointerCapture(e.pointerId);
  if (e.pointerType === "touch") {
    mobile = true;
    touch.hidden = false;
    if (e.clientX < innerWidth * 0.49) {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      return;
    }
    pointer = e.pointerId;
  }
  point(e);
  if (e.button === 0) {
    lmb = true;
    pressed.add("left");
  }
  if (e.button === 2) {
    rmb = true;
    pressed.add("right");
  }
});
window.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") {
    if (stick?.id === e.pointerId) {
      stick.dx = clamp((e.clientX - stick.x) / 49, -1, 1);
      stick.dy = clamp((stick.y - e.clientY) / 49, -1, 1);
    }
    if (pointer !== e.pointerId) return;
  } else if (mode === "play" && pointer === undefined) {
    // A second button can go down or up without a pointerdown or pointerup.
    const left = !!(e.buttons & 1),
      right = !!(e.buttons & 2);
    if (left && !lmb) pressed.add("left");
    if (right && !rmb) pressed.add("right");
    lmb = left;
    rmb = right;
  }
  point(e);
});
function lift(e: PointerEvent) {
  const id = e.pointerId;
  if (stick?.id === id) stick = undefined;
  if (fingers.has(id)) {
    const code = fingers.get(id)!;
    keys.delete(code);
    fingers.delete(id);
    touch.querySelector(`[data-code="${code}"]`)?.classList.remove("on");
    return;
  }
  if (e.pointerType === "touch" && id !== pointer) return;
  if (pointer === id) pointer = undefined;
  if (e.button === 0 || !(e.buttons & 1)) lmb = false;
  if (e.button === 2 || !(e.buttons & 2)) rmb = false;
}
overlay.addEventListener("mousedown", (e) => {
  if (e.button === 2) {
    pressed.add("right");
    rmb = true;
  } else if (e.button === 0) {
    pressed.add("left");
    lmb = true;
  }
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) lmb = false;
  if (e.button === 2) rmb = false;
});
window.addEventListener("pointerup", lift);
window.addEventListener("pointercancel", lift);
touch.innerHTML = `<div>${touchKey("ShiftLeft", "Boost")}${touchKey("Space", "Roll")}${touchKey("KeyE", "Tow")}${touchKey("KeyQ", "Ping")}</div><b>DRAG LEFT TO FLY</b><div>${touchKey("KeyX", "Echo")}${touchKey("KeyR", "Salvo")}${touchKey("KeyF", "Fire")}</div>`;
function touchKey(code: string, name: string) {
  return `<button data-code="${code}">${name}</button>`;
}
touch.addEventListener("pointerdown", (e) => {
  const b = e.target as HTMLElement,
    code = b.dataset.code;
  if (!code) return;
  audio();
  e.preventDefault();
  b.setPointerCapture(e.pointerId);
  b.classList.add("on");
  fingers.set(e.pointerId, code);
  keys.add(code);
  pressed.add(code);
});
function interrupt() {
  if (mode === "play") pause();
  score.release();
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
function input(): Input {
  const i = neutral(),
    held = (...codes: string[]) =>
      codes.some((c) => keys.has(c) || pressed.has(c));
  i.x =
    stick?.dx ??
    Number(held("KeyD", "ArrowRight")) - Number(held("KeyA", "ArrowLeft"));
  i.y =
    stick?.dy ??
    Number(held("KeyW", "ArrowUp")) - Number(held("KeyS", "ArrowDown"));
  i.boost = held("ShiftLeft", "ShiftRight");
  i.ping = pressed.has("KeyQ");
  i.roll = pressed.has("Space");
  i.echo = pressed.has("KeyX");
  const auto = held("KeyF", "KeyR");
  i.assisted = auto && !mobile;
  i.tow = held("KeyE");
  i.fire = lmb || held("KeyF", "left");
  i.paint = rmb || held("KeyR", "right");
  i.target =
    choose(f, view, mouse.x, mouse.y, i.tow, assist, auto) ??
    (i.tow
      ? choose(f, view, mouse.x, mouse.y, false, assist, auto)
      : undefined);
  i.aim = view.ray(mouse.x, mouse.y);
  return i;
}
let prev = performance.now(),
  acc = 0;
function run(now: number) {
  const dt = clamp((now - prev) * 0.001, 0, 0.1);
  prev = now;
  if (!document.hidden) {
    age += dt;
    elapsed += dt;
    flash = Math.max(0, flash - dt * 1.76);
    if (mode === "play") {
      acc += dt;
      const i = input();
      while (acc >= 1 / 90) {
        f.step(1 / 90, i);
        acc -= 1 / 90;
        pressed.clear();
        i.echo = i.roll = i.ping = false;
        for (const fx of f.fx) {
          view.effect(fx);
          score.effect(fx.action);
        }
        if (f.status !== "live") {
          acc = 0;
          break;
        }
      }
      if (mobile) {
        const b = touch.querySelector<HTMLElement>('[data-code="KeyX"]')!;
        b.textContent =
          "Echo " +
          (f.echo > 0 ? Math.ceil(f.echo) + "s" : f.save.charge + "%");
        b.classList.toggle("ready", f.save.charge >= 100);
      }
      view.render(f, dt, "play", 0, flash);
      hud.draw(f, view, mouse, i.target, mobile);
      if (f.status === "lost") lost();
      else if (f.status === "won") {
        setMode(
          "clear",
          `<div class="clear"><small>SECTOR CLEAR &nbsp; / &nbsp; ${count(f.save.leg)} OF 04</small><h2>${f.leg.name}</h2></div>`,
        );
        score.effect("clear");
      }
    } else if (mode === "clear") {
      view.render(f, dt * 0.34, "play", 0, clamp((age - 1.31) * 2.5, 0, 1));
      if (age >= 1.72) advance();
    } else if (
      ["home", "new", "scene", "kit", "choice", "ending"].includes(mode)
    ) {
      const film = mode !== "home" && mode !== "new";
      view.render(
        f,
        dt,
        film ? "film" : "menu",
        mode === "scene"
          ? sceneIndex + Math.min(0.99, age * 0.098)
          : elapsed * 0.048,
        flash,
      );
    }
    if (!["pause", "dead", "log", "help"].includes(mode))
      score.tick(
        f.c,
        mode === "play" ? (f.boss ? 2 : 1) : 0,
        mode === "play" ? f.speed : 0,
      );
  }
  requestAnimationFrame(run);
}
const flight = bookmark("far-choir", () => {
  if (
    !checkpoint ||
    mode === "home" ||
    mode === "new" ||
    mode === "ending" ||
    (mode === "help" && !fromPause)
  )
    return null;
  const live = ["play", "pause", "log", "help"].includes(mode);
  return {
    checkpoint,
    mode,
    sceneIndex,
    passage,
    state: live ? flightState(f) : undefined,
  };
});
function restoreFlight() {
  const d = flight.initial;
  if (
    !d ||
    !checkpoint ||
    JSON.stringify(checkpoint) !== JSON.stringify(d.checkpoint)
  )
    return false;
  if (d.state) {
    const live = recoverFlight(d.state, checkpoint);
    if (live) {
      f = live;
      view.clear();
      view.render(f, 0, "play", 0, 0);
      pause();
      return true;
    }
  }
  if (["choice", "kit"].includes(d.mode) && checkpoint.intermission) {
    f = new Flight(checkpoint);
    proceed();
    return true;
  }
  if (d.mode === "scene" && ["intro", "out", "end"].includes(d.passage)) {
    f = new Flight(checkpoint);
    cinema(d.passage);
    if (indexIn(d.sceneIndex, lines)) {
      sceneIndex = d.sceneIndex;
      frame();
    }
    return true;
  }
  if (!checkpoint.done && !checkpoint.intermission) {
    f = new Flight(checkpoint);
    view.render(f, 0, "play", 0, 0);
    pause();
    return true;
  }
  return false;
}
if (!restoreFlight()) home();
requestAnimationFrame(run);
