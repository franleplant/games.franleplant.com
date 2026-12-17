import { checkpoint, fits, indexIn } from "../../src/checkpoint.ts";
import { courses, daily, today, Track, type Mode, clamp } from "./courses.ts";
import { Race, Boat, hulls, step, type Input } from "./race.ts";
import {
  loadProfile,
  type Change,
  book,
  save,
  complete,
  lock,
  hullCost,
  skinCost,
  total,
} from "./profile.ts";
import { View } from "./view.ts";
import { Replay } from "./replay.ts";
import { Sound } from "./audio.ts";
import * as ui from "./ui.ts";
import { measure } from "../../arcade/metrics.ts";
const count = measure("wake-riot");
const { el } = ui;
const prefs = loadProfile();
const audio = new Sound(prefs);
const main = document.querySelector("main")!;
const canvas = el<HTMLCanvasElement>("game");
function setup() {
  try {
    return new View(canvas);
  } catch {
    main.textContent =
      "This game needs WebGL 2. Enable hardware acceleration or try another browser.";
    throw new Error("WebGL 2 unavailable");
  }
}
const view = setup();
let page: ui.Page = "home",
  mode: Mode = "tour",
  index = prefs.index,
  day = today();
let tab = mode as Mode,
  pick = index;
let race: Race,
  report: ReturnType<typeof complete>,
  guideBack: ui.Page = "home";
let countdown = 0,
  elapsed = 0,
  clock = 0,
  playing = 0,
  last = performance.now(),
  lastMap = -1;
let message = "",
  expires = 0;
let storage = true;
let film: Replay | undefined;
const keys = new Set<string>();
let pointer: number | undefined,
  button: number | undefined,
  origin = [0, 0],
  drag = 0,
  brake = false,
  swipe = false,
  request = 0;
let ghost = book(prefs, mode, index, day);
function clear() {
  keys.clear();
  drag = 0;
  brake = swipe = false;
  pointer = button = undefined;
  request = 0;
  el("pad").hidden = true;
}
function load() {
  if (mode === "daily") {
    day = today();
    index = daily(day).index;
  }
  const d = mode === "daily" ? day : undefined;
  const track =
    race && race.mode === mode && race.track.config === courses[index]
      ? race.track
      : new Track(index, d);
  ghost = book(prefs, mode, index, day);
  race = new Race(
    track,
    mode,
    mode === "daily" && page !== "garage" ? daily(day).boat : prefs.hull,
  );
  view.load(race, index, prefs.skin, !!ghost.ghost);
  last = performance.now();
}
function write(change: Change) {
  storage = save(prefs, change);
}
function echo(text: string, duration = 1.2) {
  message = text;
  expires = race.time + duration;
}
function open(next: ui.Page) {
  if (next === "guide") guideBack = page;
  redraw = true;
  page = next;
  heat.save();
  clear();
  document.body.dataset.page = next;
  el("hud").hidden = page !== "run";
  main.hidden = page === "run";
  main.innerHTML =
    page === "home"
      ? ui.home(prefs, race, index, day)
      : page === "select"
        ? ui.events(prefs, tab, pick, day)
        : page === "garage"
          ? ui.garage(prefs, mode)
          : page === "guide"
            ? ui.guide(guideBack)
            : page === "pause"
              ? ui.pause(prefs, race, index)
              : page === "film"
                ? ui.player(race.time)
                : page === "results"
                  ? ui.results(prefs, race, index, report)
                  : "";
  if (!storage && page !== "run")
    main.insertAdjacentHTML(
      "beforeend",
      '<div id="storage">Storage unavailable · Progress kept for this visit</div>',
    );
  for (const btn of main.querySelectorAll("button")) {
    if (btn.classList.contains("locked")) btn.disabled = true;
    if (btn.classList.contains("close"))
      btn.setAttribute("aria-label", "Close");
  }
  if (page === "film")
    el("seek").addEventListener("input", () =>
      film?.seek(el<HTMLInputElement>("seek").valueAsNumber),
    );
  if (page === "run") ui.hud(race, ghost.time, countdown, ghost.ghost);
  if (page === "pause") audio.update(undefined, race.track.config.region);
  ui.soundIcon(prefs.mute);
}
function start() {
  count("start");
  if (mode === "tour" && lock(prefs, index)) {
    index = prefs.index;
  }
  page = "run";
  load();
  prefs.starts++;
  write("starts");
  countdown = prefs.starts === 1 ? 4 : 3;
  elapsed = 0;
  clock = 0;
  playing = 0;
  lastMap = -1;
  message = "";
  expires = 0;
  el("hint").textContent = el("message").textContent = "";
  open("run");
  audio.play("tick");
}
function action(id: string) {
  const [cmd, n] = id.split("-"),
    i = Number(n);
  if (cmd === "mute") {
    prefs.mute = !prefs.mute;
    write("mute");
    ui.soundIcon(prefs.mute);
    if (prefs.mute) audio.stop();
    else audio.unlock();
    if (page === "pause") open("pause");
    return;
  }
  audio.unlock();
  if (cmd === "full") {
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  audio.play("click");
  switch (cmd) {
    case "film":
      film = new Replay(race);
      open("film");
      break;
    case "results":
      film = undefined;
      open("results");
      break;
    case "camera":
      if (film) film.angle = (film.angle + 1) % 3;
      break;
    case "rate":
      if (film) film.rate = film.rate === 0.5 ? 1 : film.rate === 1 ? 2 : 0.5;
      break;
    case "play":
      if (film) {
        if (film.time >= race.time) film.seek(0);
        film.paused = !film.paused;
      }
      break;
    case "home":
      page = "home";
      load();
      open("home");
      break;
    case "guide":
      open("guide");
      break;
    case "garage":
      open("garage");
      load();
      break;
    case "hull":
    case "skin":
      if ((cmd === "skin" ? skinCost : hullCost)[i] <= total(prefs)) {
        prefs[cmd] = i;
        write(cmd);
        load();
        open("garage");
      }
      break;
    case "select": {
      const y = main.querySelector(".wide")?.scrollTop ?? 0;
      if (n === undefined) {
        tab = mode;
        day = today();
        pick = tab === "daily" ? daily(day).index : index;
      } else pick = i;
      open("select");
      main.querySelector(".wide")!.scrollTop = y;
      break;
    }
    case "mode":
      tab = n as Mode;
      if (tab === "daily") {
        day = today();
        pick = daily(day).index;
      } else if (tab === "tour" && lock(prefs, pick)) pick = prefs.index;
      open("select");
      break;
    case "choose":
      mode = tab;
      index = pick;
      start();
      break;
    case "next":
      index++;
      start();
      break;
    case "start":
    case "restart":
      start();
      break;
    case "music":
      prefs.music = !prefs.music;
      write("music");
      open("pause");
      break;
    case "pause":
      open("pause");
      break;
    case "resume":
      last = performance.now();
      open("run");
      break;
  }
}
if (!document.fullscreenEnabled) el("full").hidden = true;
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest("button");
  if (!b || !b.dataset.action) return;
  b.blur();
  if (b.id === "turbo") {
    if (e.detail === 0 && page === "run") request = 0.31;
    return;
  }
  action(b.dataset.action);
});
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === "tab" || (e.target === el("seek") && k.startsWith("arrow"))) return;
  audio.unlock();
  if (
    (k === "enter" || k === " ") &&
    document.activeElement?.matches("button,a")
  )
    return;
  if (
    [" ", "arrowleft", "arrowright", "arrowup", "arrowdown", "enter"].includes(
      k,
    )
  )
    e.preventDefault();
  keys.add(k);
  if (e.repeat) return;
  if (page === "film" && film) {
    if (k === " " || k === "p") action("play");
    if (k === "escape") action("results");
    if (k === "c") action("camera");
    if (k === "arrowright" || k === "arrowleft")
      film.seek(film.time + (k === "arrowright" ? 4 : -4));
    return;
  }
  if (k === "m") action("mute");
  else if (k === "f") action("full");
  else if (k === "escape" || k === "p") {
    if (page === "run") action("pause");
    else if (page === "pause") action("resume");
    else if (page === "guide") action(guideBack);
    else if (page !== "home") action("home");
  } else if (k === "r" && ["run", "pause", "results"].includes(page))
    action("restart");
  else if (page === "run") {
    if (k === " " || k === "w" || k === "arrowup") request = 0.27;
  } else if (k === "enter" || k === " ")
    main.querySelector<HTMLButtonElement>(".primary")?.click();
  else if (k.startsWith("arrow")) {
    const buttons = Array.from(
      main.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
    );
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const shift = k === "arrowleft" || k === "arrowup" ? -1 : 1;
    const from = i < 0 && shift < 0 ? 0 : i;
    buttons[(from + shift + buttons.length) % buttons.length]?.focus();
  }
});
document.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
document.addEventListener("pointerdown", (e) => {
  audio.unlock();
  if (page !== "run" || e.button !== 0) return;
  const target = e.target as HTMLElement;
  if (target.closest("#turbo")) {
    button = e.pointerId;
    request = 0.31;
  } else if (pointer === undefined && !target.closest("button,a")) {
    pointer = e.pointerId;
    origin = [e.clientX, e.clientY];
    const pad = el("pad");
    pad.hidden = false;
    pad.style.left = origin[0] + "px";
    pad.style.top = origin[1] + "px";
    pad.style.setProperty("--dx", "0px");
  } else return;
  target.setPointerCapture(e.pointerId);
  e.preventDefault();
});
document.addEventListener("pointermove", (e) => {
  if (pointer !== e.pointerId) return;
  const dx = e.clientX - origin[0],
    dy = e.clientY - origin[1];
  const span = clamp(innerWidth * 0.135, 48, 106);
  drag = clamp((dx - Math.sign(dx) * Math.min(4, Math.abs(dx))) / span, -1, 1);
  brake = dy > 44;
  if (dy < -38 && !swipe) {
    request = 0.4;
    swipe = true;
  }
  if (dy > -16) swipe = false;
  el("pad").style.setProperty("--dx", drag * 43 + "px");
});
function up(e: PointerEvent) {
  if (e.pointerId === pointer) {
    pointer = undefined;
    drag = 0;
    brake = swipe = false;
    el("pad").hidden = true;
  }
  if (e.pointerId === button) button = undefined;
}
document.addEventListener("pointerup", up);
document.addEventListener("pointercancel", up);
document.addEventListener("contextmenu", (e) => e.preventDefault());
function suspend() {
  if (page === "film" && film) film.paused = true;
  if (page === "run") open("pause");
  clear();
  audio.stop();
}
window.addEventListener("blur", suspend);
window.addEventListener("pagehide", suspend);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
});
window.addEventListener("resize", () => view.resize());
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  suspend();
});
canvas.addEventListener("webglcontextrestored", () => view.resize());
function input(): Input {
  const held = (a: string, b: string) => keys.has(a) || keys.has(b);
  return {
    steer:
      drag + Number(held("d", "arrowright")) - Number(held("a", "arrowleft")),
    brake: brake || held("s", "arrowdown"),
    turbo:
      request > 0 ||
      button !== undefined ||
      keys.has(" ") ||
      held("w", "arrowup"),
  };
}
function tick() {
  race.tick(input());
  request = Math.max(0, request - step);
  for (const e of race.events) {
    audio.play(e);
    switch (e) {
      case "hit":
        view.shake = 0.32;
        echo("Impact", 0.64);
        break;
      case "bump":
        view.shake = 0.1;
        break;
      case "perfect":
        echo("Perfect! +0.7 s", 1.4);
        break;
      case "land":
        view.splash = 1;
        if (!race.events.includes("link") && !race.events.includes("perfect"))
          echo("Charged", 0.67);
        break;
      case "link":
        echo("Turbo link +30%");
        break;
      case "wake":
        echo("Wake jump");
        break;
      case "jump":
        echo("Big air", 0.66);
        break;
      case "lap":
        echo(
          race.player.lap === race.laps - 1
            ? "Final lap"
            : "Lap " + (race.player.lap + 1),
          1.8,
        );
        break;
      case "finish":
        count("finish");
        report = complete(prefs, race, index, day);
        write(race.mode);
        open("results");
        break;
    }
  }
}
function raceFrame(dt: number) {
  if (countdown > 0) {
    const old = Math.ceil(countdown);
    countdown = Math.max(0, countdown - dt);
    if (old !== Math.ceil(countdown)) audio.play(countdown ? "tick" : "go");
    clock = 0;
  } else {
    elapsed += dt;
    while (elapsed >= step && page === "run") {
      tick();
      elapsed -= step;
    }
    clock = race.time;
  }
  const p = race.player;
  const perfect = p.air && !p.turbo && p.charge >= 1;
  el("message").className = perfect && p.vy < 0 ? "timed" : "";
  el("message").textContent = perfect
    ? p.vy < 0
      ? "Fire now!"
      : "Wait for descent"
    : expires > race.time
      ? message
      : p.draft
        ? "Drafting +"
        : brake
          ? "Braking"
          : "";

  const controls = ui.touch
    ? "Drag to steer · Swipe up for turbo"
    : "A / D or drag to steer · Space for turbo";
  const goal =
    mode === "tour"
      ? courses[index].name + " · " + race.laps + " laps"
      : ui.title(mode) + " · " + courses[index].name;
  el("hint").textContent = countdown
    ? goal + "  /  " + controls
    : prefs.starts <= 3 && race.time < 3.2
      ? controls
      : prefs.starts <= 2 && race.time < 7.4
        ? "Orange ramps & white wakes recharge turbo"
        : "";
  if (clock - lastMap >= 0.05 || countdown || lastMap <= 0) {
    ui.hud(race, ghost.time, countdown, ghost.ghost);
    lastMap = clock;
  }
}
let slow = 0,
  redraw = true;
window.addEventListener("resize", () => (redraw = true));
function loop(now: number) {
  const dt = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  const lobby =
    page === "home" ||
    page === "garage" ||
    page === "select" ||
    (page === "guide" && guideBack === "home");
  if (!document.hidden) {
    if (page === "run") raceFrame(dt);
    if (lobby) clock += dt;
    audio.update(
      page === "run" ? race.player : undefined,
      race.track.config.region,
    );
    playing += dt;
    if (!view.cheap && playing > 1) {
      slow = Math.max(0, slow + (dt > 0.029 ? 1 : -0.35));
      if (slow > 21) {
        view.cheap = true;
        view.resize();
      }
    }
    if (page === "film" && film) {
      film.advance(dt);
      el<HTMLInputElement>("seek").valueAsNumber = film.time;
      el("replayTime").textContent =
        Math.floor(film.time) + " / " + Math.floor(race.time) + " s";
      const label = (name: string, text: string) => {
        const b = main.querySelector('[data-action="' + name + '"]')!;
        if (b.textContent !== text) b.textContent = text;
      };
      label("play", film.paused ? "Play" : "Pause");
      label("camera", film.camera);
      label("rate", film.rate + "×");
      view.draw(film.film, film.time, dt, false, [], film.camera);
    } else if (page === "run" || lobby || redraw) {
      redraw = false;
      view.draw(
        race,
        clock,
        dt,
        lobby,
        ghost.ghost ?? [],
        "Chase",
        page === "garage",
        ghost.time,
      );
    }
    el("flare").className =
      page === "run"
        ? view.shake > 0.14
          ? "impact"
          : race.player.turbo
            ? "nitro"
            : ""
        : "";
  }
  requestAnimationFrame(loop);
}
el("streaks").innerHTML = Array.from(
  { length: 21 },
  (_, i) =>
    '<i style="--a:' +
    i * 137.5 +
    "deg;--delay:-" +
    (i % 11) * 0.041 +
    's"></i>',
).join("");
const heat = checkpoint("wake-riot", () => {
  if (
    !race ||
    !(
      page === "run" ||
      page === "pause" ||
      (page === "guide" && guideBack === "pause")
    )
  )
    return null;
  const { boats, tapes, frame, bestRank, highlight } = race;
  return {
    index,
    day,
    mode,
    countdown,
    frame,
    boats,
    tapes,
    bestRank,
    highlight,
  };
});
function restoreRace() {
  const data = heat.initial;
  if (
    !data ||
    !indexIn(data.index, courses) ||
    !["tour", "daily", "ghost"].includes(data.mode) ||
    (data.mode === "daily" &&
      (data.day !== today() || daily(data.day).index !== data.index)) ||
    (data.mode === "tour" && lock(prefs, data.index)) ||
    !Number.isSafeInteger(data.frame) ||
    data.frame < 0 ||
    ![data.countdown, data.bestRank, data.highlight].every(Number.isFinite) ||
    !Array.isArray(data.boats) ||
    data.boats.length !== (data.mode === "tour" ? 7 : 1) ||
    !Array.isArray(data.tapes) ||
    data.tapes.length !== data.boats.length
  )
    return false;
  for (const [id, b] of data.boats.entries()) {
    const tape = data.tapes[id];
    if (
      !fits(b, new Boat(id, 0)) ||
      b.id !== id ||
      !indexIn(b.hull, hulls) ||
      !b.splits.every(Number.isFinite) ||
      !b.trail.every((w) => fits(w, { x: 0, s: 0 })) ||
      !Array.isArray(tape) ||
      tape.length !== 1 + Math.floor(data.frame / 10) ||
      !tape.every(
        (p) => Array.isArray(p) && p.length === 7 && p.every(Number.isFinite),
      )
    )
      return false;
  }
  if (data.boats[0].finish) return false;
  index = data.index;
  mode = data.mode;
  page = "run";
  load();
  race.boats.forEach((b, i) => Object.assign(b, data.boats[i]));
  race.tapes = data.tapes;
  race.frame = data.frame;
  race.time = clock = race.frame * step;
  race.highlight = data.highlight;
  race.bestRank = data.bestRank;
  countdown = data.countdown;
  open("pause");
  return true;
}
if (!restoreRace()) {
  load();
  open("home");
}
void document.fonts.load("italic 900 32px Barlow");
requestAnimationFrame(loop);
