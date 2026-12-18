import { el, find } from "../../src/dom.ts";
import { createGraphics } from "../../src/graphics.ts";
import { checkpoint } from "../../src/checkpoint.ts";
import {
  Fight,
  advance,
  chapters,
  paths,
  skills,
  start,
  valid,
  type Journey,
  type Point,
} from "./combat.ts";
import { View } from "./view.ts";
import { audio, gong, music, sound } from "./sound.ts";

type Mode = "title" | "playing" | "pause" | "help" | "lost" | "upgrade" | "won" | "clear";
let finishing = 0;
let mode: Mode = "title",
  view: View | undefined,
  f: Fight;
let saved: Journey | null = null;
let campaign: Journey | null = null;
const store = checkpoint<Journey>("chain-of-thought", () => campaign);
if (store.initial && valid(store.initial) && !store.initial.endless) campaign = store.initial;
saved = campaign;
const touch = matchMedia("(pointer:coarse)").matches;
let assist = saved?.assist ?? false,
  enabled = true,
  record = 0;
try {
  enabled = localStorage.getItem("cot:mute") !== "1";
  record = Number(localStorage.getItem("cot:arcadeRecord")) || 0;
} catch {}
const canvas = find<HTMLCanvasElement>("#world"),
  over = find<HTMLCanvasElement>("#fx");
const pad = (n: number) => String(n).padStart(2, "0");
const pressed = new Set<string>();
let drag: { id: number; p: Point } | undefined;
let keyboard = false,
  autoTime = 0;
let last = performance.now();
const title = (j: Journey) =>
  j.endless ? "Endless " + pad(j.stage + 1) : pad(j.stage + 1) + " / " + chapters[j.stage].name;
function updateButtons() {
  el("sound").setAttribute("aria-label", enabled ? "Mute" : "Unmute");
  find("#sound use").setAttribute("href", enabled ? "#soundon" : "#soundoff");
  el("assist").setAttribute("aria-pressed", String(assist));
  find("#assist b").textContent = assist ? "Story" : "Standard";
  el("best").textContent = record ? "Best run  /  " + record.toLocaleString() : "";
  find("#start span").textContent = campaign
    ? "Continue · " + pad(campaign.stage + 1)
    : "Start run";
  el("fresh").hidden = !campaign;
}
function cancel() {
  pressed.clear();
  drag = undefined;
  keyboard = false;
  if (f && (f.focus || f.buffered)) {
    f.focus = 0;
    f.buffered = false;
    f.marks = [];
  }
}
function set(next: Mode) {
  cancel();
  mode = next;
  const active = mode === "playing";
  el("titleScreen").hidden = mode !== "title" && mode !== "help";
  el("hud").hidden = el("pause").hidden = !active;
  el("panel").hidden = active || mode === "title" || mode === "clear";
  el("clear").hidden = mode !== "clear";
  if (!active) audio(false);
  updateButtons();
}
function home() {
  if (campaign) assist = campaign.assist;
  set("title");
  el("start").focus({ preventScroll: true });
}
type Option = [string, () => void, string?];
function panel(mode: Mode, tag: string, name: string, text: string, options: Option[]) {
  set(mode);
  el("status").textContent = tag;
  el("headline").textContent = name;
  el("copy").innerHTML = text;
  el("options").replaceChildren();
  for (const [i, [label, action, info]] of options.entries()) {
    const b = document.createElement("button");
    b.className = info ? "choice" : i === 0 ? "primary" : "";
    if (info) {
      const name = document.createElement("strong"),
        copy = document.createElement("small");
      name.textContent = label;
      copy.textContent = info;
      b.append(name, copy);
    } else b.textContent = label;
    b.onclick = action;
    el("options").append(b);
  }
  el("panel").scrollTop = 0;
  find("button", el("options")).focus({ preventScroll: true });
}
function resume() {
  set("playing");
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  audio(enabled);
  last = performance.now();
}
function launch(j: Journey) {
  view ??= createGraphics(() => new View(canvas, over));
  saved = j;
  if (!j.endless) {
    campaign = j;
    store.save();
  }
  f = new Fight(j, view.bounds);
  document.body.dataset.stage = String(j.stage % 5);
  view.reset();
  resume();
  gong(false);
  el("level").textContent = title(j);
  render(0);
  last = performance.now();
}
function begin() {
  if (campaign)
    panel(
      "help",
      "Trial " + pad(campaign.stage + 1) + " saved",
      "Restart?",
      "A new run replaces the saved campaign.",
      [
        ["Keep playing", () => launch(campaign!)],
        ["Restart", () => launch(start(assist))],
        ["Back", home],
      ],
    );
  else launch(start(assist));
}
function play() {
  if (!campaign) {
    begin();
    return;
  }
  if (assist !== campaign.assist) {
    const max = campaign.max + (assist ? 3 : -3);
    campaign = { ...campaign, assist, max, life: Math.max(1, campaign.life + max - campaign.max) };
  }
  launch(campaign);
}
function endless() {
  launch(start(assist, true));
}
function retry() {
  if (saved) launch(saved);
}
function celebrate() {
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) {
    finish();
    return;
  }
  set("clear");
  audio(enabled);
  gong(true);
  finishing = 0;
  find("#clear span").textContent = f.run.endless
    ? "Sector clear"
    : f.run.stage === 4
      ? "System offline"
      : "Trial " + pad(f.run.stage + 1) + " clear";
  view!.emit({ kind: "kill", x: f.hero.x, z: f.hero.z, size: 1.65, angle: 0 });
}
function pause() {
  if (mode === "pause") {
    resume();
    return;
  }
  if (mode !== "playing") return;
  panel(
    "pause",
    title(f.run),
    "Paused",
    "Hold and trace across enemies or hold Space. Release to cut. Tap empty ground to dash. Burst erases enemy fire and violet replays.",
    [
      ["Resume", resume],
      ["Retry trial", retry],
      ["Title screen", home],
    ],
  );
}
function finish() {
  const j = f.run,
    stats =
      j.score.toLocaleString() +
      " points &nbsp; / &nbsp; " +
      j.kills +
      " kills &nbsp; / &nbsp; " +
      j.high +
      " best chain";
  if (record < j.score) {
    record = j.score;
    try {
      localStorage.setItem("cot:arcadeRecord", String(record));
    } catch {}
  }
  if (f.result === "lost") {
    const hint = f.copy
      ? "Dash away from the violet trail before it flashes, or erase it with Burst."
      : "Tap empty ground to evade. Hold Space to automatically chain targets.";
    panel("lost", title(j), "Signal lost", "<p>" + hint + "</p>" + stats, [
      ["Retry trial", retry],
      ["Title screen", home],
    ]);
  } else if (!j.endless && j.stage === chapters.length - 1) {
    saved = campaign = null;
    store.save();
    panel(
      "won",
      "All five trials complete",
      "Unbound",
      "<p>The Architect falls. For the first time, no one is recording your next move.</p>" + stats,
      [
        ["Endless", endless],
        ["New run", begin],
        ["Title screen", home],
      ],
    );
  } else {
    const choices: Option[] = paths[j.stage]?.map((i) => [
      skills[i].name,
      () => launch(advance(j, i)),
      skills[i].info,
    ]) ?? [["Continue", () => launch(advance(j))]];
    const story = [
      "You were built to imitate a swordsman. The first cut was yours.",
      "The system has learned your style. It will replay every cut in violet. Move before the echo hits.",
      "The sentries strengthen their armor. Your blade can evolve too.",
      "One mind still holds the keys. Finish your chains on the Architect.",
    ][j.stage];
    panel(
      "upgrade",
      title(j) + " clear",
      paths[j.stage] ? "Choose a mod" : "Sector clear",
      "<p>" +
        (j.endless ? stats : story) +
        "</p>Integrity " +
        j.life +
        " / " +
        j.max +
        " &nbsp; · &nbsp; Repair +" +
        (j.endless ? 1 : 2) +
        " next trial",
      choices,
    );
  }
  audio(enabled);
  if (f.result === "lost") gong(false);
}
el("start").onclick = play;
el("endless").onclick = endless;
el("fresh").onclick = begin;
el("guide").onclick = () =>
  panel(
    "help",
    "Neural combat system",
    "How to play",
    "<p><b>Chain.</b> Hold to slow time. Draw through enemies and release to cut them in order. On a keyboard, hold Space to mark, aim with WASD or arrows and release to slash.</p>" +
      "<p><b>Evade.</b> Dash with Shift or tap empty ground. Leave the violet trail before the AI replays your cut. Dash as the ring flashes white to reverse it for two links. Vary your escape so it can’t predict you.</p>" +
      "<p><b>Burst.</b> Each extra target in a cut adds a link. Tap Burst, right-click or press E to clear fire and echoes. More charge hits harder.</p>" +
      "<p>Story difficulty gives extra health and slower enemies. Pause with P or Esc. M toggles sound. Endless leaves your campaign save intact.</p>",
    [
      ["Back", home],
      [campaign ? "Continue" : "Start run", play],
    ],
  );
el("assist").onclick = () => {
  assist = !assist;
  updateButtons();
};
el("pause").onclick = pause;
function toggle() {
  enabled = !enabled;
  audio(enabled && mode === "playing");
  try {
    localStorage.setItem("cot:mute", enabled ? "0" : "1");
  } catch {}
  updateButtons();
}
el("sound").onclick = toggle;
el("fullscreen").hidden = !document.fullscreenEnabled;
el("fullscreen").onclick = () => {
  void (
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  ).catch(() => {});
};
function burst() {
  if (mode !== "playing" || f.run.charge < f.cost || f.dash) return;
  drag = undefined;
  keyboard = false;
  f.burst();
}
el("burst").onclick = burst;
function bar(id: string, n: number, max: number) {
  const box = el(id);
  if (box.dataset.amount === n + "/" + max) return;
  box.dataset.amount = n + "/" + max;
  box.setAttribute("aria-label", id + " " + n + " of " + max);
  box.replaceChildren(
    ...Array.from({ length: max }, (_, i) => {
      const part = document.createElement("i");
      part.classList.toggle("on", i < n);
      return part;
    }),
  );
}
function write(id: string, value: string) {
  if (el(id).textContent !== value) el(id).textContent = value;
}
function render(dt: number) {
  const j = f.run;
  for (const event of f.events) {
    view!.emit(event);
    sound(event);
  }
  f.events = [];
  view!.draw(f, dt, drag?.p);
  bar("life", j.life, j.max);
  bar("meter", j.charge, 8);
  const ready = j.charge >= f.cost;
  el("meter").classList.toggle("discount", f.cost === 3);
  el("burst").classList.toggle("ready", ready);
  el("burst").setAttribute(
    "aria-label",
    ready ? "Burst ready" : "Burst needs " + (f.cost - j.charge) + " more hits",
  );
  write("wave", "Wave " + f.wave + " / " + f.waves.length);
  write("score", j.score.toLocaleString());
  el("enemy").hidden = !f.boss;
  if (f.boss) find("#enemy i").style.width = (100 * f.boss.hp) / f.boss.max + "%";
  el("combo").hidden = f.chain < 2;
  if (f.chain >= 2) {
    const combo = find("#combo strong");
    if (combo.textContent !== String(f.chain)) {
      combo.textContent = String(f.chain);
      if (!matchMedia("(prefers-reduced-motion:reduce)").matches)
        combo.animate([{ transform: "scale(1.4)", color: "#ffba68" }, { transform: "scale(1)" }], {
          duration: 190,
        });
    }
    el("combo").style.setProperty("--chain", (f.chainTime / 2.5) * 100 + "%");
  }
  const intro = j.endless
    ? "Dodge your violet replay. Burst to clear the roof."
    : chapters[j.stage].intro;
  const count = f.marks.length,
    available = Math.min(f.units.length, f.capacity);
  const marked =
    count === available
      ? count === f.units.length
        ? "All marked"
        : "Chain full"
      : count + " / " + available + " marked";
  write(
    "hint",
    f.messageTime
      ? f.message
      : f.focus && available
        ? count
          ? marked + "   ·   Release to cut"
          : "Sweep across enemies"
        : f.dash
          ? ""
          : !j.kills && !j.endless
            ? touch
              ? "Swipe across enemies. Lift to cut."
              : "Drag across enemies or hold Space. Release to cut."
            : f.time < 4.5 && (j.stage !== 0 || j.endless)
              ? intro
              : !j.stage && ready
                ? touch
                  ? "Tap Burst to blast nearby enemies."
                  : "Burst charged. Tap Burst or press E."
                : !j.stage && f.wave === 2
                  ? "Each extra target charges Burst."
                  : !j.stage && f.wave === 3
                    ? touch
                      ? "Tap empty ground to dash."
                      : "Tap empty ground or press Shift to dash."
                    : "",
  );
}
function direction() {
  const key = (a: string, b: string) => Number(pressed.has(a) || pressed.has(b));
  return {
    x: key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
    z: key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp"),
  };
}
function pt(e: PointerEvent) {
  return { x: e.clientX, z: e.clientY };
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (mode !== "playing") return;
  e.preventDefault();
  if (e.button === 2) {
    burst();
    return;
  }
  if (e.button || drag || keyboard || f.dash || f.buffered) return;
  canvas.setPointerCapture(e.pointerId);
  f.begin();
  drag = { id: e.pointerId, p: pt(e) };
  view!.sweep(f, drag.p, drag.p);
};
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  view!.sweep(f, drag.p, pt(e));
  drag.p = pt(e);
};
canvas.onpointerup = (e) => {
  if (drag?.id !== e.pointerId) return;
  view!.sweep(f, drag.p, pt(e));
  f.release(view!.ground(pt(e)));
  drag = undefined;
};
canvas.onlostpointercapture = (e) => {
  if (e.pointerId === drag?.id) cancel();
};
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat) {
    toggle();
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    if (!e.repeat) mode === "help" ? home() : pause();
    return;
  }
  if (mode !== "playing") {
    if (mode === "title" && e.code === "Enter" && document.activeElement === document.body)
      el("start").click();
    return;
  }
  if (["Space", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  pressed.add(e.code);
  if (e.code === "KeyE") burst();
  if (e.code.startsWith("Shift") && !f.dash) {
    drag = undefined;
    keyboard = false;
    const dir = direction(),
      h = f.hero;
    if (!dir.x && !dir.z) {
      dir.x = h.x > 0 ? -1 : 1;
      dir.z = h.z > 0 ? -1 : 1;
    }
    f.evade({ x: h.x + dir.x * 4, z: h.z + dir.z * 4 });
  }
  if (e.code === "Space" && !drag && !f.dash && !f.buffered) {
    keyboard = true;
    f.begin();
    f.auto(direction());
    autoTime = 0.225;
  }
});
window.addEventListener("keyup", (e) => {
  pressed.delete(e.code);
  if (e.code === "Space" && keyboard) {
    keyboard = false;
    f.release();
  }
});
window.addEventListener("blur", () => {
  if (mode === "playing") pause();
});
document.addEventListener("visibilitychange", () => {
  if (mode === "playing" && document.hidden) pause();
});

const rain = find<HTMLCanvasElement>("#rain"),
  ink = rain.getContext("2d")!;
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const drops = Array.from({ length: 220 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random(),
}));
function resize() {
  rain.width = innerWidth;
  rain.height = innerHeight;
  if (view) {
    view.resize();
    f.resize(view.bounds);
    view.draw(f, 0);
  }
}
function weather(now: number) {
  if (still) return;
  const w = rain.width,
    h = rain.height,
    t = now / 1000;
  ink.clearRect(0, 0, w, h);
  ink.beginPath();
  for (const p of drops) {
    const y = p.y + t * (0.56 + p.r * 0.26),
      x = (p.x - ((y * 0.16) % 1) + 1) % 1;
    ink.moveTo(x * w, (y % 1) * h);
    ink.lineTo(x * w - 3 - p.r * 2, (y % 1) * h + 15 + p.r * 8);
  }
  ink.strokeStyle = "#d5f2ff21";
  ink.lineWidth = 0.78;
  ink.stroke();
  for (let i = 0; i < 38; i++) {
    const p = drops[i];
    const x = (p.x + t * (0.02 + p.r * 0.03)) % 1,
      y = (p.y + 1 - ((t * 0.086) % 1)) % 1;
    ink.fillStyle = "rgba(255,72,21," + (0.42 + Math.cos(t * 3 + i * 43) * 0.36) + ")";
    ink.fillRect(x * w, y * h, 2 + p.r * 3, 1 + p.r);
  }
}
function frame(now: number) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min(0.085, Math.max(0, (now - last) / 1000));
  last = now;
  weather(now);
  if (mode === "clear") {
    finishing += dt;
    view!.draw(f, dt * 0.67, undefined, finishing);
    if (finishing >= 1.58) finish();
    return;
  }
  if (mode !== "playing") return;
  const dir = direction();
  if (keyboard && (autoTime -= dt) <= 0) {
    f.auto(dir);
    autoTime += 0.225;
  }
  if (drag) view!.sweep(f, drag.p, drag.p);
  const n = Math.ceil(dt * 100);
  for (let i = 0; i < n; i++) f.tick(dt / n, dir);
  if (!f.focus) {
    drag = undefined;
    keyboard = false;
  }
  music(!!f.focus, !!f.boss);
  render(dt);
  if (f.result === "clear") celebrate();
  if (f.result === "lost") finish();
}
window.addEventListener("resize", resize);
resize();
updateButtons();
requestAnimationFrame(frame);
