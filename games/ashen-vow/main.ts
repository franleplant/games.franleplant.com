import bytes from "./engine.wasm";
import logo from "./nameplate.webp";
import { checkpoint } from "../../src/checkpoint.ts";
import { battle, fps, fx, gate, type Run } from "./sim.ts";
import { scene } from "./scene.ts";
import * as sound from "./audio.ts";

const spells = [
  [
    "Dash",
    "Rush forward, cutting foes and dodging hits.",
    "0 0",
    "#ff511559",
  ],
  [
    "Tide",
    "Soak and repel foes. Counter a red warning to recharge Bolt faster.",
    "100% 0",
    "#20c4ff59",
  ],
  [
    "Bolt",
    "Hit the strongest foe and all wet foes. Double damage if both apply.",
    "0 100%",
    "#961bef59",
  ],
  [
    "Bloom",
    "Heal 40% and block all hits for two seconds.",
    "100% 100%",
    "#26eb9159",
  ],
];
const upgrades = [
  [
    "Honed steel",
    "+28% blade damage",
    "M4 20 19 5m-8 15-7-7m3 3 11-14h4v4L9 18M3 19l2 2",
  ],
  ["Quickdraw", "Swing your katana faster", "M14 2 3 14h7l-1 8 12-13h-8z"],
  [
    "Fox eyes",
    "+10% critical chance",
    "M1 12q11-16 22 0-11 16-22 0M12 7l3 5-3 5-3-5z",
  ],
  [
    "Wind cut",
    "Longer, stronger third strike",
    "M2 19Q8 3 22 3L10 8 6 14zM6 21q6-8 14-10M12 22l8-5",
  ],
  [
    "Soul drink",
    "Heal 1 HP per kill",
    "M12 2C9 8 4 11 5 16a7 7 0 0 0 14 0c1-5-4-8-7-14M8 14q-1 4 4 5",
  ],
  [
    "Iron heart",
    "+74 max HP and heal 74",
    "M12 21C-7 9 6 0 12 7 18 0 31 9 12 21M9 12h6m-3-3v6",
  ],
  [
    "Spirit arts",
    "+40% skill damage",
    "M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM4 4l3 3m10 10 3 3m-3-13 3-3M4 20l3-3",
  ],
  [
    "Flow",
    "−8% base cooldowns",
    "M4 2h16M4 22h16M6 2v4l6 6-6 6v4m12-20v4l-6 6 6 6v4M8 6h8m-8 13h8",
  ],
  [
    "Foxfire",
    "A spirit attacks every 1.3s",
    "M13 2c1 8-8 7-6 13l-3-3c-3 14 20 14 16 0l-3 3c2-9-4-13-4-13zM10 20l2-7 2 7",
  ],
];
const areas = ["Maple Pass", "Lantern Ford", "Snow Keep"];
const bosses = ["Red Oni", "River Spirit", "Ashen Lord"];
const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
function write(id: string, value: string) {
  if (el(id).textContent !== value) el(id).textContent = value;
}
const sim = battle(bytes);
let s = sim.read();
const base = s.duration;
let view: Awaited<ReturnType<typeof scene>>;
const auto = el<HTMLInputElement>("auto"),
  panel = el<HTMLDialogElement>("panel");
type Screen =
  | "loading"
  | "title"
  | "playing"
  | "pause"
  | "learn"
  | "upgrade"
  | "dead"
  | "quit";
let screen: Screen = "loading",
  last = 0,
  fraction = 0,
  until = 0,
  best = 0,
  muted = false;
const queue: number[] = [];
const saved = checkpoint<Run>("ashen-vow-road", () =>
  screen === "loading"
    ? undefined
    : screen === "title" || screen === "learn" || screen === "dead"
      ? null
      : sim.save(),
);
try {
  muted = localStorage.getItem("ash:mute") === "1";
  best = Number(localStorage.getItem("road:best")) || 0;
  auto.checked = localStorage.getItem("road:auto") === "1";
} catch {}
function store() {
  try {
    localStorage.setItem(
      "road:best",
      String(Math.max(best, Number(localStorage.getItem("road:best")) || 0)),
    );
    localStorage.setItem("ash:mute", muted ? "1" : "0");
    localStorage.setItem("road:auto", auto.checked ? "1" : "0");
  } catch {}
}
auto.onchange = store;
function label() {
  btn("audio").setAttribute("aria-label", muted ? "Enable sound" : "Mute");
  btn("audio")
    .querySelector("use")!
    .setAttribute("href", muted ? "#quiet" : "#volume");
}
function mute() {
  muted = !muted;
  label();
  sound.enable(!muted);
  if (!muted) sound.chime();
  store();
}
label();
el<HTMLImageElement>("logo").src = logo;
function icon(i: number) {
  const [, , pos, light] = spells[i];
  return (
    '<span class="icon" style="--pos:' +
    pos +
    ";--light:" +
    light +
    '"><b></b></span>'
  );
}
function cast(i: number) {
  if (screen === "playing" && !s.cooldown[i] && !queue.includes(i))
    queue.push(i);
}
const buttons = spells.map(([name, description], i) => {
  const b = document.createElement("button");
  b.className = "spell";
  b.setAttribute("aria-label", name);
  b.title = description;
  b.innerHTML = icon(i) + name + "<kbd>" + (i + 1) + "</kbd>";
  b.onclick = () => cast(i);
  el("skills").append(b);
  return { b, timer: b.querySelector("b")! };
});
function notice(msg: string, length = 1.65) {
  write("cue", msg);
  until = s.tick + fps * length;
}
const meters = () => Math.floor(s.distance / 20);
const region = () => (s.stage - 1) % 3;
function hud() {
  write("level", String(s.level));
  write("hp", s.hp + " / " + s.maxHp);
  write("meters", meters() + " m");
  write("kills", String(s.kills));
  const boss = s.enemies.find((e) => e.kind === 6);
  const r = region();
  el("hud").classList.toggle("night", r === 1);
  el("journey").classList.toggle("boss", !!boss);
  write("area", boss ? bosses[r] : s.stage + " · " + areas[r]);
  for (const [key, v] of [
    ["life", s.hp / s.maxHp],
    ["xp", s.xp / s.goal],
    ["progress", boss ? boss.hp / boss.maxHp : s.travel / gate],
  ] as const) {
    el(key).style.transform = "scaleX(" + v + ")";
  }
  if (boss?.tell)
    notice("Strike in " + (boss.tell / fps).toFixed(1) + "s", 0.04);
  if (s.tick >= until) write("cue", "");
  btn("upgrade").hidden = !s.bank;
  if (s.bank)
    write("upgradeLabel", "Upgrade" + (s.bank > 1 ? " ×" + s.bank : ""));
  buttons.forEach(({ b, timer }, i) => {
    const cd = s.cooldown[i],
      display = cd ? String(Math.ceil(cd / fps)) : "";
    if (timer.textContent !== display) {
      b.classList.toggle("cool", !!cd);
      b.setAttribute("aria-disabled", String(!!cd));
      timer.textContent = display;
    }
    if (cd) b.style.setProperty("--sweep", (360 * cd) / s.duration[i] + "deg");
  });
}
function dialog(
  page: Screen,
  heading: string,
  sub: string,
  ok: string,
  cancel: string,
) {
  screen = page;
  queue.length = 0;
  sound.enable(false);
  write("heading", heading);
  write("sub", sub);
  el("actions").replaceChildren();
  el("autoLabel").hidden = !(
    screen === "pause" ||
    screen === "learn" ||
    screen === "upgrade"
  );
  btn("ok").hidden = !ok;
  write("ok", ok);
  write("cancel", cancel);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  if (ok) btn("ok").focus({ preventScroll: true });
  saved.save();
}
function showTitle() {
  screen = "title";
  sound.enable(false);
  panel.close();
  el("hud").hidden = btn("pause").hidden = true;
  el("title").hidden = false;
  el("record").hidden = !best;
  write("record", "Best distance  ·  " + best + " m");
  saved.save();
}
function help() {
  dialog(
    "learn",
    "How to play",
    "You run and fight automatically. Every third cut sweeps the pack. Tap Upgrade to spend your levels.",
    "Start run",
    "Back",
  );
  el("actions").innerHTML = spells
    .map(
      ([name, desc], i) =>
        '<div class="row">' +
        icon(i) +
        "<div><strong>" +
        name +
        " · " +
        base[i] / fps +
        "s</strong>" +
        desc +
        "</div></div>",
    )
    .join("");
}
function stats() {
  return meters() + " m · " + s.kills + " slain · Level " + s.level;
}
function pause() {
  if (screen !== "playing" && screen !== "quit") return;
  const build = upgrades.flatMap(([name], i) =>
    s.ranks[i] ? [name + " " + s.ranks[i]] : [],
  );
  dialog("pause", "Paused", stats(), "Resume", "End run");
  if (build.length) el("actions").textContent = build.join(" · ");
}
function apply(i: number) {
  const name = upgrades[s.choices[i]][0];
  sim.choose(i);
  s = sim.read();
  notice("↑ " + name);
}
function resume() {
  while (auto.checked && s.bank && s.hp) apply(0);
  screen = "playing";
  panel.close();
  last = 0;
  fraction = 0;
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  sound.enable(!muted);
  hud();
  saved.save();
}
function start(restore = false) {
  if (!restore) sim.reset(Math.floor(Math.random() * 0x100000000));
  s = sim.read();
  queue.length = 0;
  until = 0;
  view.reset();
  el("title").hidden = true;
  el("hud").hidden = btn("pause").hidden = false;
  hud();
  view.paint(s, 0, 0);
  if (restore) {
    screen = "playing";
    pause();
  } else {
    resume();
    sound.chime();
  }
}
function pick(i: number) {
  if (screen !== "upgrade" || !s.bank) return;
  apply(i);
  resume();
  sound.chime();
}
function choose() {
  if (screen !== "playing" || !s.bank) return;
  dialog(
    "upgrade",
    "Level " + s.level,
    "Choose an upgrade for this run" +
      (s.bank > 1 ? " · " + s.bank + " available" : ""),
    "",
    "Decide later",
  );
  s.choices.forEach((n, i) => {
    const [name, desc, path] = upgrades[n];
    const b = document.createElement("button");
    b.className = "choice";
    const detail = n === 8 && s.ranks[n] ? "Stronger spirit attacks" : desc;
    b.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="' +
      path +
      '"/></svg><span><strong>' +
      name +
      " <em>Rank " +
      (s.ranks[n] + 1) +
      "</em></strong>" +
      detail +
      "</span>";
    b.onclick = () => pick(i);
    el("actions").append(b);
  });
  el("actions").querySelector("button")!.focus({ preventScroll: true });
}
function finish() {
  const record = meters() > best;
  best = Math.max(best, meters());
  store();
  dialog(
    "dead",
    record ? "New record" : "Run ended",
    stats(),
    "Run again",
    "Main menu",
  );
  el("actions").textContent = "Best distance · " + best + " m";
  sound.enable(!muted);
  sound.chime(false);
}
function back() {
  switch (screen) {
    case "playing":
    case "quit":
      pause();
      break;
    case "pause":
    case "upgrade":
      resume();
      break;
    case "learn":
    case "dead":
      showTitle();
      break;
  }
}
function confirm() {
  if (screen === "pause" || screen === "quit") resume();
  else if (screen === "title" || screen === "dead" || screen === "learn")
    start();
}
btn("cancel").onclick = () => {
  if (screen === "pause")
    dialog(
      "quit",
      "End this run?",
      "You will lose your current upgrades.",
      "Keep running",
      "End run",
    );
  else if (screen === "upgrade") resume();
  else showTitle();
};
btn("audio").onclick = mute;
btn("ok").onclick = btn("begin").onclick = confirm;
btn("pause").onclick = pause;
btn("help").onclick = help;
btn("upgrade").onclick = choose;
panel.oncancel = (e) => {
  e.preventDefault();
  back();
};
window.addEventListener("keydown", (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "p" || key === "escape") {
    e.preventDefault();
    back();
  }
  if (key === "m") mute();
  if (key === "u") choose();
  if (key === "enter" && !document.activeElement?.matches("button,a,input"))
    confirm();
  if (/^[1-4]$/.test(key)) {
    const i = Number(key) - 1;
    if (screen === "upgrade" && i < 3) pick(i);
    else cast(i);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (screen === "playing") pause();
    sound.enable(false);
  }
});
window.addEventListener("pagehide", () => {
  if (screen === "playing") pause();
});
window.addEventListener("resize", () => {
  if (!view) return;
  view.resize();
  if (!el("hud").hidden) view.paint(s, 0, 0);
});
function tick() {
  const previous = s;
  const skill = queue.shift();
  sim.advance(skill);
  s = sim.read();
  view.update(s, previous);
  sound.score(s);
  if (skill !== undefined && !s.cooldown[skill])
    notice("No target in range", 0.8);
  if (s.effects.some((e) => e.kind === fx.gate))
    notice("Gate cleared  ·  +25% HP");
  if (s.effects.some((e) => e.kind === fx.parry))
    notice("Parry  ·  Bolt recharges");
  if (s.level > previous.level) {
    if (auto.checked) apply(0);
    else notice("Level " + s.level + "!");
    sound.chime();
  }
  hud();
  if (!s.hp) finish();
}
function frame(ms: number) {
  const dt = last ? Math.min(0.13, (ms - last) / 1000) : 0;
  last = ms;
  if (screen === "playing") {
    fraction += dt * fps;
    while (fraction >= 1 && screen === "playing") {
      fraction--;
      tick();
    }
    view.paint(s, fraction, dt);
  } else if (screen === "title" || screen === "learn") view.title(ms / 1000);
  requestAnimationFrame(frame);
}
scene(el("world"))
  .then((renderer) => {
    view = renderer;
    btn("begin").disabled = btn("help").disabled = false;
    if (sim.restore(saved.initial)) start(true);
    else showTitle();
    requestAnimationFrame(frame);
  })
  .catch(() => {
    el("record").hidden = false;
    write("record", "Unable to load the road. Reload to retry.");
  });
