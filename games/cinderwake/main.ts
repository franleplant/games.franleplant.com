import {
  Game,
  journey,
  restore,
  stepTime,
  drawReady,
  cost,
  type Mode,
  type Run,
  type Input,
} from "./engine.ts";
import {
  center,
  clamp,
  dist,
  bearing,
  point,
  regions,
  seals,
  vows,
  weapons,
} from "./world.ts";
import { Scene } from "./scene.ts";
import { Frames } from "./motion.ts";
const frames = new Frames();
import { Sound } from "./audio.ts";
import * as ui from "./ui.ts";

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const { panel, buttons, primary, row } = ui;
const play = $("#play"),
  menus = $("#menus"),
  back = $("#back"),
  canvas = $("#view") as HTMLCanvasElement;
play.innerHTML = ui.hud();
const key = "cinderwake.1";
let storage = true;
function read(id: string) {
  try {
    return JSON.parse(localStorage.getItem(key + id) || "null");
  } catch {
    storage = false;
    return null;
  }
}
function write(id: string, v: unknown) {
  try {
    localStorage.setItem(key + id, JSON.stringify(v));
  } catch {
    storage = false;
  }
}
const record = {
  unlocked: 0,
  wins: 0,
  best: 0,
  daily: 0,
  date: "",
  cycle: 0,
  perfect: 0,
  falls: 0,
  attempts: 0,
  sound: true,
  reduced: false,
  ...read("record"),
};
const initial = read("run");
let snapshot = JSON.stringify(initial);
let saved = restore(initial);
const sound = new Sound();
sound.enabled = record.sound;
let scene: Scene;
try {
  scene = new Scene(canvas, $("#ink") as HTMLCanvasElement);
} catch (e) {
  menus.innerHTML = panel(
    "Cinderwake",
    "Graphics unavailable",
    "<p>Enable WebGL 2 or try a browser with hardware acceleration.</p>",
  );
  throw e;
}
scene.reduced = record.reduced;
const titleRun = journey(818);
let game = new Game(saved || journey(818));
type Screen =
  | "home"
  | "setup"
  | "guide"
  | "records"
  | "pause"
  | "map"
  | "photo"
  | "play";
let screen: Screen = "home",
  returnTo: Screen = "home",
  mode: Mode = "normal",
  weapon = 0;
let last = performance.now(),
  lag = 0,
  lastSave = 0,
  noteTime = 0,
  showing = "",
  grace = 0;
let step = false,
  nova = false,
  mouseDraw = false;
const keys = new Set<string>();
const held = new Set<string>();
const pad = $("#stick");
let drag: {
  x: number;
  y: number;
  ox: number;
  oy: number;
  id: number;
  start: number;
  moved: boolean;
  touch: boolean;
} | null = null;
const utc = () => new Date().toISOString().slice(0, 10);
function syncJourney() {
  if (!storage) return true;
  const disk = read("run");
  const latest = JSON.stringify(disk);
  if (!storage || snapshot === latest) return true;
  snapshot = latest;
  saved = restore(disk);
  game = new Game(saved || journey(818));
  Object.assign(record, read("record"));
  go("home");
  return false;
}
function persistJourney() {
  snapshot = JSON.stringify(saved);
  write("run", saved);
}
function save() {
  if (!saved) return;
  if (!syncJourney()) return;
  saved = game.s;
  persistJourney();
  lastSave = game.s.clock;
}
function saveRecord() {
  write("record", record);
}
function wipe() {
  keys.clear();
  game.s.p.draw = 0;
  drag = null;
  tapDirection = undefined;
  step = nova = mouseDraw = false;
  held.clear();
  pad.style.display = "none";
}
function toggle() {
  Object.assign(record, read("record"));
  sound.mute();
  record.sound = sound.enabled;
  saveRecord();
  $('[data-do="sound"]').innerHTML = ui.icon(sound.enabled ? "sound" : "mute");
}
function homeScene() {
  return (
    ["home", "setup", "records"].includes(screen) ||
    (screen === "guide" && returnTo === "home")
  );
}
function menu() {
  const s = game.s,
    r = regions[s.act],
    act = ui.roman[s.act];
  switch (screen) {
    case "home":
      return ui.intro(saved || s, !!saved, record.wins);
    case "setup":
      return ui.setup(weapon, mode, record.unlocked, record.cycle, !!saved);
    case "guide":
      return ui.guide();
    case "map":
      return ui.mapPanel(s);
    case "photo":
      return (
        '<div class="lens">' +
        row(
          buttons("minus", "−", "tool"),
          buttons("plus", "+", "tool"),
          buttons("clean", "Hide controls", "secondary"),
          buttons("pause", "Return", "secondary"),
        ) +
        "<p>Drag to orbit · Tap to show controls</p></div>"
      );
    case "records":
      return panel(
        "Chronicle",
        "Echoes of dawn",
        `
  <div class="stats">${record.attempts} journeys · ${record.wins} dawns · Ascent ${record.cycle}</div>
  <p>${record.unlocked + 1}/3 weapons · ${record.perfect} counters · ${record.falls} cliff kills</p>
  <p>Fastest pilgrimage &nbsp; ${record.best ? ui.time(record.best) : "No time yet"}<br>Today’s daily &nbsp; ${record.date === utc() ? ui.time(record.daily) : "No time yet"}</p>
  <p>Win a Pilgrimage or Daily to unlock Ascent. Defeat each higher cycle to climb again.</p>
  ${primary("home", "Return")}`,
      );
    case "pause":
      return panel(
        ui.modeNames[s.mode] + " · " + r.name + " · " + ui.time(s.clock),
        "Journey paused",
        row(
          primary("resume", "Resume"),
          buttons("map", "Map"),
          buttons("guide", "Guide"),
          buttons("home", "Save & exit"),
        ) +
          "<p>" +
          r.story +
          "</p>" +
          ui.bag(s) +
          row(
            buttons("photo", "Photo mode"),
            buttons(
              "reduce",
              record.reduced ? "Motion reduced" : "Full motion",
            ),
            buttons("mute", record.sound ? "Sound on" : "Sound off"),
          ) +
          "<small>" +
          (storage
            ? "Saved on this device"
            : "Storage unavailable · Keep this page open") +
          "</small>",
      );
  }
  switch (s.panel) {
    case "gift":
    case "seal":
    case "cache":
      return ui.pickup(s);
    case "shop":
      return ui.shop(s);
    case "lost":
    case "won":
      return ui.results(s);
    case "cross":
      return panel(
        "Guardian fallen · " + act,
        r.boss,
        `<p>${r.end}</p>
  <p>${weapons[s.act + 1].name} unlocked for future journeys.<br>Choose a vow and enter ${regions[s.act + 1].name} at full life.</p><div class="cards vows">${vows[s.act].map((v, j) => buttons("vow-" + j, ui.symbol(j + 2 * s.act) + "<b>" + v.name + "</b><span>" + v.info + "</span>", "card")).join("")}</div>`,
      );
    case "trial":
      return panel(
        "Optional · Three waves",
        "Blood trial",
        `<p>Face three elite packs. Victory grants a relic, 45 coins and a permanent 12% power boost for this journey.</p>${row(buttons("pass", "Walk away"), primary("accept", "Take the trial"))}`,
      );
    case "spring":
      return panel(
        "The fox spring",
        "A quiet offering",
        `<p>${s.p.hp} / ${s.p.max} life · ${s.p.fire} / ${cost(s)} fire</p>${row(buttons("accept", "Heal 65 & fill fire", "secondary"), buttons("pass", "+14 maximum life", "secondary"))}`,
      );
    case "revive":
      return panel(
        "Ember of life",
        "Rise again?",
        `<p>Return to ${s.world.isles[s.checkpoint].name} with full life and fire. This fight will reset. ${s.mode === "story" ? "Gentle mode grants unlimited revivals." : "Revivals left here · " + s.hearts}</p>${row(primary("accept", "Rekindle"), buttons("pass", "End journey"))}`,
      );
    default:
      return "";
  }
}
function active() {
  return screen === "play" && !game.s.panel;
}
function go(next: Screen) {
  const was = homeScene();
  if (
    next === "pause" ||
    next === "map" ||
    next === "photo" ||
    next === "guide"
  ) {
    sound.active = false;
    sound.volume();
  }
  screen = next;
  scene.photo = next === "photo";
  orbit = null;
  wipe();
  lag = 0;
  frames.clear();
  if (was !== homeScene()) scene.first = true;
  if (was && next === "play" && saved) write("exited", null);
  const html = menu();
  if (html) grace = performance.now() + 160;
  menus.innerHTML = html;
  play.hidden = !active();
  back.hidden = next !== "home";
  if (!active() && !homeScene()) save();
  if (active()) {
    showing = "pending";
    $('[data-do="sound"]').innerHTML = ui.icon(
      sound.enabled ? "sound" : "mute",
    );
    update();
  }
}
function notify(t: string, seconds = 1.8) {
  $("#toast").textContent = t;
  noteTime = game.s.clock + seconds;
}
function advance() {
  if (!syncJourney()) return;
  Object.assign(record, read("record"));
  const s = game.s;
  if (s.panel === "cross") {
    record.unlocked = Math.max(record.unlocked, s.act + 1);
    saveRecord();
  }
  if (s.panel === "lost" || s.panel === "won") {
    record.perfect += s.perfect;
    record.falls += s.falls;
    if (s.panel === "won") {
      record.wins++;
      if (s.mode !== "story") record.cycle = Math.max(record.cycle, s.tier + 1);
      if (s.mode === "normal")
        record.best = Math.min(record.best || Infinity, s.clock);
      if (s.mode === "daily") {
        const d = String(s.seed).replace(/^(....)(..)(..)$/, "$1-$2-$3");
        record.daily = Math.min(
          record.date === d ? record.daily : Infinity,
          s.clock,
        );
        record.date = d;
      }
    }
    saveRecord();
    saved = null;
    persistJourney();
  } else save();
  game.changed = false;
  go("play");
}
function command(a: string) {
  sound.unlock();
  const [op, arg] = a.split("-"),
    n = Number(arg);
  switch (op) {
    case "setup":
      go("setup");
      break;
    case "mode":
      mode = arg as Mode;
      if (mode === "daily") weapon = 0;
      go("setup");
      break;
    case "arm":
      weapon = n;
      go("setup");
      break;
    case "start": {
      if (!syncJourney()) return;
      Object.assign(record, read("record"));
      const seed =
        mode === "daily"
          ? Number(utc().replaceAll("-", ""))
          : Math.floor(Math.random() * 0x100000000);
      saved = journey(seed, weapon, mode, mode === "ascent" ? record.cycle : 0);
      record.attempts++;
      saveRecord();
      game = new Game(saved);
      save();
      go("play");
      notify("I   ·   " + regions[0].name, 1.6);
      break;
    }
    case "photo":
      go("photo");
      break;
    case "clean":
      $(".lens").hidden = true;
      break;
    case "minus":
      scene.distance = Math.min(21, scene.distance + 1.3);
      break;
    case "plus":
      scene.distance = Math.max(4, scene.distance - 1.3);
      break;
    case "resume":
      if (!syncJourney()) return;
      go("play");
      break;
    case "home":
      if (saved && !homeScene()) write("exited", saved.seed);
      go("home");
      break;
    case "records":
      go("records");
      break;
    case "back":
      go(returnTo);
      break;
    case "pause":
      go("pause");
      break;
    case "map":
      go("map");
      break;
    case "guide":
      returnTo = screen;
      go("guide");
      break;
    case "sound":
      toggle();
      break;
    case "mute":
      toggle();
      go("pause");
      break;
    case "reduce":
      Object.assign(record, read("record"));
      scene.reduced = record.reduced = !record.reduced;
      saveRecord();
      go("pause");
      break;
    case "go":
      game.go(n);
      go("play");
      break;
    case "buy":
      game.buy(n);
      advance();
      break;
    case "vow":
    case "pick":
    case "accept":
    case "leave":
    case "pass": {
      const next = game.s.panel === "cross";
      game.choose(op === "pick" || op === "vow" ? n : op === "pass" ? -1 : 0);
      advance();
      if (next)
        notify(ui.roman[game.s.act] + "   ·   " + regions[game.s.act].name, 2);
      break;
    }
  }
}
document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (b?.dataset.do && !b.disabled) command(b.dataset.do);
});
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.code;
  if (!e.repeat) sound.unlock();
  if (k === "KeyM" && !e.repeat) {
    toggle();
    if (screen === "pause") go("pause");
    return;
  }
  if (active()) {
    keys.add(k);
    if (
      [
        "Space",
        "Tab",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ].includes(k)
    )
      e.preventDefault();
    if (e.repeat) return;
    if (k === "Space" || k === "KeyE") step = true;
    if (k === "KeyQ" || k === "KeyK") nova = true;
    if (k === "Escape" || k === "KeyP") go("pause");
    if (k === "KeyV") go("photo");
    if (k === "Tab" || k === "KeyG") go("map");
  } else if (!e.repeat) {
    if (screen === "photo") {
      if (k === "KeyV" || k === "Escape" || k === "KeyP") go("pause");
      if (k === "ArrowLeft") scene.yaw -= 0.24;
      if (k === "ArrowRight") scene.yaw += 0.24;
      if (k === "ArrowUp") scene.pitch = Math.min(1.44, scene.pitch + 0.13);
      if (k === "ArrowDown") scene.pitch = Math.max(0.02, scene.pitch - 0.13);
      if (k === "KeyH") $(".lens").hidden = !$(".lens").hidden;
      if (k === "Equal") command("plus");
      if (k === "Minus") command("minus");
      return;
    }
    if (k === "Escape" || k === "KeyP" || (screen === "map" && k === "KeyG")) {
      if (screen === "map" || screen === "pause") go("play");
      else if (screen === "guide") go(returnTo);
      else if (screen !== "play") go("home");
      else if (["shop", "trial"].includes(game.s.panel)) command("pass");
    }
    if (
      k === "Enter" &&
      !(document.activeElement instanceof HTMLButtonElement) &&
      !(document.activeElement instanceof HTMLAnchorElement) &&
      performance.now() > grace
    ) {
      e.preventDefault();
      if (screen === "setup" && saved) {
        menus.querySelector<HTMLButtonElement>('[data-do="start"]')?.focus();
        return;
      }
      const btn =
        menus.querySelector<HTMLButtonElement>(".primary:not(:disabled)") ??
        menus.querySelector<HTMLButtonElement>(
          ".card:not(:disabled),.secondary:not(:disabled)",
        );
      if (btn?.dataset.do) command(btn.dataset.do);
    }
    const choices = [
      ...menus.querySelectorAll<HTMLButtonElement>(
        ".card,.ware,.node,.secondary",
      ),
    ];
    if (
      k.startsWith("Digit") &&
      choices[numeric(k)] &&
      !choices[numeric(k)].disabled
    )
      choices[numeric(k)].click();
    const arrows = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"];
    if (arrows.includes(k)) {
      const all = [
        ...menus.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
      ];
      if (all.length) {
        e.preventDefault();
        const pos = all.findIndex((b) => b === document.activeElement);
        const direction = arrows.indexOf(k) % 2 === 0 ? 1 : -1;
        const from = pos < 0 && direction < 0 ? 0 : pos;
        all[(from + direction + all.length) % all.length].focus();
      }
    }
  }
});
function numeric(code: string) {
  return Number(code.slice(-1)) - 1;
}
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("contextmenu", (e) => e.preventDefault());
let orbit: { x: number; y: number; id: number; moved: boolean } | null = null;
canvas.addEventListener("wheel", (e) => {
  if (scene.photo)
    scene.distance = clamp(scene.distance + e.deltaY * 0.02, 4, 21);
});
canvas.addEventListener("pointerdown", (e) => {
  if (scene.photo) {
    canvas.setPointerCapture(e.pointerId);
    orbit = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    return;
  }
  if (!active()) return;
  e.preventDefault();
  sound.unlock();
  if (e.button === 2) {
    nova = true;
    return;
  }
  if (e.button !== 0 || drag) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {
    x: e.clientX,
    y: e.clientY,
    ox: e.clientX,
    oy: e.clientY,
    id: e.pointerId,
    start: performance.now(),
    moved: false,
    touch: e.pointerType !== "mouse",
  };
});
canvas.addEventListener("pointermove", (e) => {
  if (orbit?.id === e.pointerId) {
    const dx = e.clientX - orbit.x,
      dy = e.clientY - orbit.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.5) orbit.moved = true;
    scene.yaw -= dx * 0.008;
    scene.pitch = clamp(scene.pitch + dy * 0.006, 0.02, 1.44);
    orbit.x = e.clientX;
    orbit.y = e.clientY;
    return;
  }
  if (active() && e.pointerType === "mouse") {
    // Extra button changes during a held drag are pointermove events.
    if (e.button === 2 && e.buttons & 2) nova = true;
    if (drag?.id === e.pointerId && !(e.buttons & 1)) drag = null;
  }
  if (!drag || drag.id !== e.pointerId) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  const dx = drag.x - drag.ox,
    dy = drag.y - drag.oy,
    d = Math.hypot(dx, dy);
  if (d > 8) drag.moved = true;
  if (drag.touch && drag.moved) {
    if (d > 65) {
      drag.ox += (dx * (d - 65)) / d;
      drag.oy += (dy * (d - 65)) / d;
    }
    pad.style.display = "flex";
    pad.style.left = drag.ox + "px";
    pad.style.top = drag.oy + "px";
    const scale = Math.min(1, 38 / (d || 1));
    pad.firstElementChild!.setAttribute(
      "style",
      "transform:translate(" + dx * scale + "px," + dy * scale + "px)",
    );
  }
});
const release = (e: PointerEvent) => {
  if (orbit?.id === e.pointerId) {
    if (!orbit.moved) $(".lens").hidden = false;
    orbit = null;
    return;
  }
  if (e.pointerId === drag?.id) {
    if (
      !drag.moved &&
      e.type === "pointerup" &&
      performance.now() - drag.start < 245
    ) {
      step = true;
      const aim = scene.ground(e.clientX, e.clientY);
      if (!drag.touch || dist(aim, game.s.p) > 1.5)
        tapDirection = bearing(game.s.p, aim);
    }
    drag = null;
    pad.style.display = "none";
  }
  if (held.delete(String(e.pointerId))) mouseDraw = held.size > 0;
};
let tapDirection: number | undefined;
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
window.addEventListener("lostpointercapture", release);
for (const id of ["step", "sun", "blade"])
  $("#" + id).addEventListener("pointerdown", (e) => {
    if (!active()) return;
    e.preventDefault();
    sound.unlock();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (id === "step") step = true;
    else if (id === "sun") nova = true;
    else {
      held.add(String(e.pointerId));
      mouseDraw = true;
    }
  });
function input(): Input {
  const key = (...k: string[]) => Number(k.some((v) => keys.has(v)));
  let x = key("ArrowRight", "KeyD") - key("ArrowLeft", "KeyA"),
    z = key("ArrowDown", "KeyS") - key("ArrowUp", "KeyW");
  if (!x && !z && drag) {
    if (drag.touch) {
      if (drag.moved) {
        x = (drag.x - drag.ox) / 39;
        z = (drag.y - drag.oy) / 39;
      }
    } else if (drag.moved || performance.now() - drag.start > 122) {
      const p = scene.ground(drag.x, drag.y);
      x = p.x - game.s.p.x;
      z = p.z - game.s.p.z;
    }
  }
  if (step && tapDirection !== undefined && !x && !z)
    ({ x, z } = point(tapDirection));
  const d = Math.hypot(x, z),
    // Ease into motion outside the stick's dead zone, retaining full diagonal speed.
    scale = d <= 0.18 ? 0 : Math.min(1, (d - 0.18) / 0.82) / d;
  return {
    x: x * scale,
    z: z * scale,
    draw: mouseDraw || !!key("ShiftLeft", "ShiftRight", "KeyJ"),
    step,
    nova,
  };
}
function hint(s: Run) {
  const touch = matchMedia("(pointer:coarse)").matches;
  const move = touch ? "Drag anywhere" : "Use WASD, arrows or hold the mouse";
  if (!storage && s.clock < 5)
    return "Saving unavailable. Keep this page open.";
  if (s.first) {
    if (s.clock < 2.1) return move + ". Close in to auto-strike.";
    return touch
      ? "Tap to Step as red fills. A perfect counter returns damage."
      : "Step with Space as red fills to counter.";
  }
  if (s.encounter < 0) {
    if (
      s.world.foxes.some(
        (f) =>
          !f.found &&
          f.home === center(s.world, s.p).id &&
          s.world.isles[f.home].clear,
      )
    )
      return "Find the white fox at the edge. Three grant an extra revival.";
    if (game.navigate.length)
      return (
        "Walking to " +
        s.world.isles[game.navigate.at(-1)!].name +
        " · Move to cancel"
      );
    if (seals(s.world) === 2)
      return "Throne open · Visit the smithy on the way";
    return (
      "Choose a path on the map" +
      (touch ? "." : " with Tab.") +
      " Break both seals."
    );
  }
  if (s.encounter === 6 && s.enemies[0]?.phase >= 2)
    return touch
      ? "Ward up · Counter or charge Draw to pierce."
      : "Ward up · Counter or hold Shift and release to pierce.";
  if (s.p.fire >= cost(s))
    return touch ? "Nova ready · Tap the sun" : "Nova ready · Q or right-click";
  if (s.kills < 5 && s.perfect === 0)
    return touch
      ? "Tap as red fills to counter."
      : "Press Space as red fills to counter.";
  if (s.kills < 10)
    return touch
      ? "Hold Draw. Release on white to launch foes in the ring."
      : "Hold Shift. Release on white to launch foes in the ring.";
  return "";
}
function update() {
  const s = game.s,
    p = s.p;
  ui.vitals(s);
  for (const [id, r] of [
    ["step", 1 - p.step / stepTime(s)],
    ["sun", p.fire / cost(s)],
    ["blade", p.draw / drawReady],
  ] as const) {
    const node = $("#" + id);
    node.style.setProperty("--amount", Math.round(clamp(r, 0, 1) * 100) + "%");
    node.classList.toggle("ready", r >= 1);
  }
  if (s.clock > noteTime) $("#toast").textContent = "";
  const tip = hint(s);
  if (tip !== showing) {
    $("#tips").textContent = tip;
    showing = tip;
  }
}
function signs() {
  const s = game.s,
    p = s.p,
    w = s.world,
    ctx = scene.ctx,
    i = center(w, p),
    fight = s.encounter >= 0;
  const candidates = fight ? s.enemies : i.links.map((j) => w.isles[j]);
  ctx.font = "600 13px Barlow, sans-serif";
  const width = innerWidth,
    height = innerHeight;
  const mid = scene.screen(p, 1.21);
  const portrait = width <= height;
  const controls = Math.min(
    $("#skills").getBoundingClientRect().top,
    $("#tips").textContent ? $("#tips").getBoundingClientRect().top : height,
  );
  const labels: { x: number; y: number; width: number }[] = [];
  const l = 36,
    r = width - 36,
    t = Math.min(mid.y - 32, portrait ? 112 : 96),
    b = Math.max(mid.y + 24, controls - 40);
  for (const a of candidates) {
    const pos = scene.screen(a, 1.54);
    if (fight && pos.x > 0 && pos.x < width && pos.y > 29 && pos.y < height)
      continue;
    if (!fight && dist(a, p) > 34) continue;
    const dx = pos.x - mid.x,
      dy = pos.y - mid.y;
    const u = Math.min(
      1,
      Math.abs(dx) < 0.01 ? Infinity : (dx > 0 ? r - mid.x : l - mid.x) / dx,
      Math.abs(dy) < 0.01 ? Infinity : (dy > 0 ? b - mid.y : t - mid.y) / dy,
    );
    const y = mid.y + dy * u;
    let x = mid.x + dx * u;
    if (!fight) {
      const side = dx < 0 ? -1 : 1;
      if (Math.abs(y - mid.y) < 59 && Math.abs(x - mid.x) < 73)
        x = mid.x + side * 73;
      const span =
        ctx.measureText("✓ " + ("name" in a ? a.name : "")).width + 26;
      for (const placed of labels) {
        const gap = (placed.width + span) / 2 + 6;
        if (Math.abs(placed.y - y) < 40 && Math.abs(placed.x - x) < gap) {
          const outer = placed.x + side * gap;
          x =
            outer > width - span / 2 || outer < span / 2
              ? placed.x - side * gap
              : outer;
        }
      }
      x = clamp(x, span / 2, width - span / 2);
      labels.push({ x, y, width: span });
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-7, -8);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#211726";
    ctx.stroke();
    ctx.fillStyle = fight
      ? "#ff4940"
      : game.navigate.includes(a.id)
        ? "#67fff6"
        : "#ffdc86";
    ctx.fill();
    ctx.restore();
    if ("name" in a) {
      const name = a.id === 6 ? (seals(w) < 2 ? "Sealed" : "Throne") : a.name;
      ctx.font = "600 13px Barlow, sans-serif";
      ctx.textAlign = "center";
      const text = (a.clear ? "✓ " : "") + name,
        tw = ctx.measureText(text).width + 14,
        tx = clamp(x, tw / 2 + 3, width - tw / 2 - 3);
      ctx.fillStyle = "#14222de6";
      ctx.fillRect(tx - tw / 2, y + 11, tw, 20);
      ctx.fillStyle = "#fff3dd";
      ctx.fillText(text, tx, y + 25);
    }
  }
}
function suspend() {
  if (active()) go("pause");
  wipe();
  if (!homeScene()) save();
  sound.active = false;
  sound.volume();
}
window.addEventListener("resize", () => scene.resize());
window.addEventListener("storage", (event) => {
  if (event.key === key + "run" || event.key === null) syncJourney();
});
window.addEventListener("blur", suspend);
window.addEventListener("pagehide", suspend);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
  else last = performance.now();
});
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  suspend();
});
canvas.addEventListener("webglcontextrestored", () => scene.resize());
let slow = 0;
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0.001, (now - last) * 0.001));
  if (document.hidden || (!active() && now - last < 32)) {
    requestAnimationFrame(frame);
    return;
  }
  last = now;
  const title = homeScene(),
    s = game.s;
  if (active()) {
    lag += dt;
    while (lag >= 1 / 60 && active()) {
      const frozen = game.freeze > 0;
      frames.capture(s);
      game.tick(input());
      if (!frozen) {
        step = nova = false;
        tapDirection = undefined;
      }
      lag -= 1 / 60;
      if (game.changed) {
        if (s.panel) advance();
        else {
          game.changed = false;
          save();
        }
      }
    }
    if (s.clock - lastSave >= 2) save();
    if (active()) update();
    if (!scene.low) {
      slow = dt > 0.036 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 33) {
        scene.low = true;
        scene.resize();
      }
    }
  }
  const effects = game.fx.splice(0);
  for (const f of effects) {
    if (f.kind === "note" || f.kind === "boss") notify(f.value);
    if (f.kind === "hurt") {
      $("#pain").animate([{ opacity: 0.88 }, { opacity: 0 }], {
        duration: 480,
      });
    }
  }
  sound.playFrame(effects);
  if (active() || title)
    sound.tick(
      title ? 0 : s.act,
      active() && s.encounter >= 0,
      active() && s.encounter === 6,
    );
  scene.draw(
    title ? titleRun : active() ? frames.sample(s, lag * 60) : s,
    dt,
    title,
    !active() && !title,
    effects,
  );
  if (active()) signs();
  requestAnimationFrame(frame);
}
go(
  saved && saved.seed !== read("exited")
    ? saved.panel
      ? "play"
      : "pause"
    : "home",
);
requestAnimationFrame(frame);
